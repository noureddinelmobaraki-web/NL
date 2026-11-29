/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useState } from 'react';
import { ChevronDown, SlidersHorizontal, RefreshCw } from 'lucide-react';
import {
  DEFAULT_KARAOKE_SETTINGS,
  type KaraokeExportSettings,
  type KaraokePosition,
  type KaraokeTagStyle,
} from '../types';

const FONT_OPTIONS = ['Cairo', 'Readex Pro', 'Tahoma', 'Arial'] as const;

interface SubKaraokeSettingsAccordionProps {
  settings: KaraokeExportSettings;
  onChange: (next: KaraokeExportSettings) => void;
}

export function SubKaraokeSettingsAccordion({
  settings,
  onChange,
}: SubKaraokeSettingsAccordionProps) {
  const [open, setOpen] = useState(false);

  const update = <K extends keyof KaraokeExportSettings>(
    key: K,
    value: KaraokeExportSettings[K],
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-right hover:bg-white/[0.03] transition-colors"
      >
        <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
          <SlidersHorizontal className="w-4 h-4 text-sky-400 shrink-0" />
          <span>إعدادات الكاريوكي والتوقيت (ASS / Offset)</span>
        </span>
        <span className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
          <span className="hidden sm:inline">
            {settings.fontName} · {settings.fontSize}px · \{settings.tagStyle} ·{' '}
            {settings.offsetMs >= 0 ? `+${settings.offsetMs}` : settings.offsetMs}ms
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Font Family */}
          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="font-medium text-slate-400">الخط (Font Family)</span>
            <select
              value={settings.fontName}
              onChange={(e) => update('fontName', e.target.value)}
              className="h-10 rounded-xl bg-slate-950/80 border border-white/10 px-3 text-sm text-slate-100 focus:outline-none focus:border-sky-400/70"
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font} value={font} className="bg-slate-950 text-slate-100">
                  {font}
                </option>
              ))}
            </select>
          </label>

          {/* Font Size */}
          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="flex items-center justify-between font-medium text-slate-400">
              <span>حجم الخط</span>
              <span className="font-mono tabular-nums text-sky-300">{settings.fontSize}px</span>
            </span>
            <input
              type="range"
              min={32}
              max={108}
              step={2}
              value={settings.fontSize}
              onChange={(e) => update('fontSize', Number(e.target.value))}
              className="h-10 accent-sky-400 cursor-pointer"
            />
          </label>

          {/* Karaoke Tag Style */}
          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="font-medium text-slate-400">نمط وسم الكاريوكي</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-white/10">
              {(
                [
                  { id: 'kf', label: '\\kf تدرّج ناعم' },
                  { id: 'k', label: '\\k فوري' },
                ] as Array<{ id: KaraokeTagStyle; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update('tagStyle', opt.id)}
                  className={`h-8 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    settings.tagStyle === opt.id
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Position */}
          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="font-medium text-slate-400">موضع الترجمة</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950/80 border border-white/10">
              {(
                [
                  { id: 'bottom', label: 'أسفل' },
                  { id: 'middle', label: 'وسط' },
                  { id: 'top', label: 'أعلى' },
                ] as Array<{ id: KaraokePosition; label: string }>
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => update('position', pos.id)}
                  className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                    settings.position === pos.id
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          {/* Colors */}
          <div className="flex items-center gap-3 sm:col-span-2">
            <label className="flex-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-xs text-slate-300">
              <span>النص الأساسي</span>
              <input
                type="color"
                value={settings.primaryColor}
                onChange={(e) => update('primaryColor', e.target.value)}
                className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-xs text-slate-300">
              <span>لون التمييز</span>
              <input
                type="color"
                value={settings.highlightColor}
                onChange={(e) => update('highlightColor', e.target.value)}
                className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-white/10 px-3 py-2 text-xs text-slate-300">
              <span>الحد الخارجي</span>
              <input
                type="color"
                value={settings.outlineColor}
                onChange={(e) => update('outlineColor', e.target.value)}
                className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Timing Offset Nudge */}
          <div className="sm:col-span-2 flex flex-col gap-1.5 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-400">إزاحة التوقيت الدقيقة (Offset)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums text-sky-300" dir="ltr">
                  {settings.offsetMs >= 0 ? `+${settings.offsetMs} ms` : `${settings.offsetMs} ms`}
                </span>
                <button
                  type="button"
                  onClick={() => onChange({ ...DEFAULT_KARAOKE_SETTINGS })}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-100 transition-colors"
                  title="استعادة الإعدادات الافتراضية"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>افتراضي</span>
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => update('offsetMs', Math.max(-2000, settings.offsetMs - 50))}
                className="px-2.5 h-9 rounded-lg bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white font-mono text-xs tabular-nums"
                dir="ltr"
              >
                -50ms
              </button>
              <input
                type="range"
                min={-1500}
                max={1500}
                step={10}
                value={settings.offsetMs}
                onChange={(e) => update('offsetMs', Number(e.target.value))}
                className="flex-1 accent-sky-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => update('offsetMs', Math.min(2000, settings.offsetMs + 50))}
                className="px-2.5 h-9 rounded-lg bg-slate-950/80 border border-white/10 text-slate-300 hover:text-white font-mono text-xs tabular-nums"
                dir="ltr"
              >
                +50ms
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
