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
    <div className="sw-card sw-card--static overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full min-h-[44px] flex items-center justify-between gap-4 px-5 py-3.5 text-right hover:bg-[#1B1464]/45 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2.5 text-sm font-semibold text-white">
          <SlidersHorizontal className="w-4 h-4 text-[#00FFFF] shrink-0" />
          <span>إعدادات الكاريوكي والتوقيت (ASS / Offset)</span>
        </span>
        <span className="flex items-center gap-3 text-xs sw-font-mono font-mono tabular-nums">
          <span className="hidden sm:inline text-[#C0C0C0]" dir="ltr">
            {settings.fontName} ·{' '}
            <span className="text-[#00FFFF]">{settings.fontSize}px</span> ·{' '}
            <span className="text-[#00FFFF]">\{settings.tagStyle}</span> ·{' '}
            {settings.offsetMs >= 0 ? `+${settings.offsetMs}` : settings.offsetMs}ms
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#00FFFF] transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="px-5 pb-5 pt-4 border-t border-[#00FFFF]/20 bg-[#080824]/75 flex flex-col gap-4">
          {/* Row 1: Asymmetric 1.1fr 1.1fr 0.9fr 0.9fr */}
          <div className="sw-accordion-grid-top">
            {/* Font Family */}
            <label className="flex flex-col gap-1.5 text-xs text-slate-200">
              <span className="font-medium text-[#C0C0C0]">الخط (Font Family)</span>
              <select
                value={settings.fontName}
                onChange={(e) => update('fontName', e.target.value)}
                className="sw-input min-h-[44px] md:h-10 px-3 text-base lg:text-sm"
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font} value={font} className="bg-[#0A0A2E] text-white">
                    {font}
                  </option>
                ))}
              </select>
            </label>

            {/* Font Size */}
            <label className="flex flex-col gap-1.5 text-xs text-slate-200">
              <span className="flex items-center justify-between font-medium text-[#C0C0C0]">
                <span>حجم الخط</span>
                <span className="sw-font-mono font-mono tabular-nums text-[#00FFFF]">
                  {settings.fontSize}px
                </span>
              </span>
              <div className="min-h-[44px] md:h-10 flex items-center">
                <input
                  type="range"
                  min={32}
                  max={108}
                  step={2}
                  value={settings.fontSize}
                  onChange={(e) => update('fontSize', Number(e.target.value))}
                  className="w-full cursor-pointer"
                />
              </div>
            </label>

            {/* Karaoke Tag Style */}
            <div className="flex flex-col gap-1.5 text-xs text-slate-200">
              <span className="font-medium text-[#C0C0C0]">نمط وسم الكاريوكي</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#080824] border border-[#00FFFF]/20">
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
                    className={`min-h-[44px] md:min-h-[34px] px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      settings.tagStyle === opt.id
                        ? 'sw-btn-primary'
                        : 'sw-btn-ghost'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Position */}
            <div className="flex flex-col gap-1.5 text-xs text-slate-200">
              <span className="font-medium text-[#C0C0C0]">موضع الترجمة</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080824] border border-[#00FFFF]/20">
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
                    className={`min-h-[44px] md:min-h-[34px] px-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      settings.position === pos.id
                        ? 'sw-btn-primary'
                        : 'sw-btn-ghost'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: Asymmetric 1.15fr 0.85fr (3-Column Stacked Color Pickers | Offset Nudge) */}
          <div className="sw-accordion-grid-bottom pt-2 border-t border-[#00FFFF]/15">
            {/* Colors: 3-column stacked on mobile, horizontal on sm+ */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex flex-col sm:flex-row items-center sm:justify-between gap-2 rounded-lg bg-[#080824] border border-[#00FFFF]/20 px-3 py-2.5 text-xs text-slate-200 text-center sm:text-right">
                <span className="text-[#C0C0C0]">النص الأساسي</span>
                <input
                  type="color"
                  value={settings.primaryColor}
                  onChange={(e) => update('primaryColor', e.target.value)}
                  className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              </label>
              <label className="flex flex-col sm:flex-row items-center sm:justify-between gap-2 rounded-lg bg-[#080824] border border-[#00FFFF]/20 px-3 py-2.5 text-xs text-slate-200 text-center sm:text-right">
                <span className="text-[#C0C0C0]">لون التمييز</span>
                <input
                  type="color"
                  value={settings.highlightColor}
                  onChange={(e) => update('highlightColor', e.target.value)}
                  className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              </label>
              <label className="flex flex-col sm:flex-row items-center sm:justify-between gap-2 rounded-lg bg-[#080824] border border-[#00FFFF]/20 px-3 py-2.5 text-xs text-slate-200 text-center sm:text-right">
                <span className="text-[#C0C0C0]">الحد الخارجي</span>
                <input
                  type="color"
                  value={settings.outlineColor}
                  onChange={(e) => update('outlineColor', e.target.value)}
                  className="w-8 h-8 rounded bg-transparent border-0 cursor-pointer shrink-0"
                />
              </label>
            </div>

            {/* Timing Offset Nudge */}
            <div className="flex flex-col justify-center gap-1.5 text-xs text-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#C0C0C0]">إزاحة التوقيت الدقيقة (Offset)</span>
                <div className="flex items-center gap-2">
                  <span className="sw-font-mono font-mono tabular-nums text-[#00FFFF]" dir="ltr">
                    {settings.offsetMs >= 0 ? `+${settings.offsetMs} ms` : `${settings.offsetMs} ms`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange({ ...DEFAULT_KARAOKE_SETTINGS })}
                    className="sw-btn-ghost inline-flex items-center justify-center gap-1 min-h-[44px] md:min-h-[28px] px-2 text-[11px] cursor-pointer"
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
                  className="sw-btn-secondary min-h-[44px] md:min-h-[36px] px-2.5 sw-font-mono font-mono text-xs tabular-nums cursor-pointer shrink-0"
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
                  className="flex-1 min-w-0 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => update('offsetMs', Math.min(2000, settings.offsetMs + 50))}
                  className="sw-btn-secondary min-h-[44px] md:min-h-[36px] px-2.5 sw-font-mono font-mono text-xs tabular-nums cursor-pointer shrink-0"
                  dir="ltr"
                >
                  +50ms
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
