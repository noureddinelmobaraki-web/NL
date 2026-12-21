import React, { useRef } from 'react';
import { Aperture, Droplets, Type, Upload } from 'lucide-react';
import type {
  EditorialStudioConfig,
  LiquidGlassConfig,
  Optical35mmConfig,
  TypographyConfig,
} from '../types/editorial.types';
import {
  BUILTIN_ARABIC_FONTS,
  BUILTIN_LATIN_FONTS,
  type ManifestFontAsset,
} from '../utils/assetLoader';
import { ED_TEXT_PRESETS } from '../utils/colorStudio';

export interface TypographyAndOpticalPanelProps {
  config: EditorialStudioConfig;
  manifestFonts: ManifestFontAsset[];
  customFontFamilies: string[];
  onPatchTypography: (patch: Partial<TypographyConfig>) => void;
  onPatchLiquidGlass: (patch: Partial<LiquidGlassConfig>) => void;
  onPatchOptical35mm: (patch: Partial<Optical35mmConfig>) => void;
  onSelectManifestFont: (font: ManifestFontAsset, target: 'latin' | 'arabic') => Promise<void>;
  onUploadCustomFont: (file: File, target: 'latin' | 'arabic') => Promise<void>;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
}) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-neutral-400">{label}</span>
      <span className="text-neutral-200 font-medium tabular-nums">
        {Number.isInteger(step) ? value : value.toFixed(2)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-white cursor-pointer"
    />
  </label>
);

export const TypographyAndOpticalPanel: React.FC<TypographyAndOpticalPanelProps> = ({
  config,
  manifestFonts,
  customFontFamilies,
  onPatchTypography,
  onPatchLiquidGlass,
  onPatchOptical35mm,
  onSelectManifestFont,
  onUploadCustomFont,
}) => {
  const latinFontInputRef = useRef<HTMLInputElement | null>(null);
  const arabicFontInputRef = useRef<HTMLInputElement | null>(null);

  const { typography, liquidGlass, optical35mm } = config;

  const latinManifest = manifestFonts.filter((f) => f.script === 'latin' || f.script === 'both');
  const arabicManifest = manifestFonts.filter((f) => f.script === 'arabic' || f.script === 'both');

  const handleFontSelect = async (val: string, target: 'latin' | 'arabic') => {
    const manifestMatch = manifestFonts.find((f) => f.family === val);
    if (manifestMatch) {
      await onSelectManifestFont(manifestMatch, target);
      return;
    }
    if (target === 'latin') {
      onPatchTypography({ fontFamily: val });
    } else {
      onPatchTypography({ arabicFontFamily: val });
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1. Typography & Fonts */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3.5">
        <div className="flex items-center gap-2 font-bold text-white">
          <Type className="w-4 h-4 text-neutral-300" />
          <span>الخطوط والتنسيق التحريري</span>
        </div>

        <input
          ref={latinFontInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) await onUploadCustomFont(file, 'latin');
            e.target.value = '';
          }}
        />
        <input
          ref={arabicFontInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) await onUploadCustomFont(file, 'arabic');
            e.target.value = '';
          }}
        />

        {/* Latin Font */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-400">الخط اللاتيني الأساسي</span>
            <button
              type="button"
              onClick={() => latinFontInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>رفع خط محلي</span>
            </button>
          </div>
          <select
            value={typography.fontFamily}
            onChange={(e) => handleFontSelect(e.target.value, 'latin')}
            className="w-full h-9 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white focus:outline-none focus:border-white/35"
          >
            <optgroup label="خطوط مدمجة">
              {BUILTIN_LATIN_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
            {latinManifest.length > 0 && (
              <optgroup label="مكتبة خطوط الاستوديو">
                {latinManifest.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            )}
            {customFontFamilies.length > 0 && (
              <optgroup label="خطوط مرفوعة محلياً">
                {customFontFamilies.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Arabic Font */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-400">الخط العربي</span>
            <button
              type="button"
              onClick={() => arabicFontInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              <span>رفع خط عربي</span>
            </button>
          </div>
          <select
            value={typography.arabicFontFamily}
            onChange={(e) => handleFontSelect(e.target.value, 'arabic')}
            className="w-full h-9 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white focus:outline-none focus:border-white/35"
          >
            <optgroup label="خطوط عربية مدمجة">
              {BUILTIN_ARABIC_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
            {arabicManifest.length > 0 && (
              <optgroup label="مكتبة خطوط الاستوديو">
                {arabicManifest.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
            )}
            {customFontFamilies.length > 0 && (
              <optgroup label="خطوط مرفوعة محلياً">
                {customFontFamilies.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Colors */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-neutral-400">لون النص الأساسي</span>
              <div className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-black px-2 h-8">
                <input
                  type="color"
                  value={typography.textColor}
                  onChange={(e) => onPatchTypography({ textColor: e.target.value.toUpperCase() })}
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[11px] text-neutral-200 uppercase">
                  {typography.textColor}
                </span>
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-neutral-400">لون الكلمة النشطة</span>
              <div className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-black px-2 h-8">
                <input
                  type="color"
                  value={typography.activeWordColor}
                  onChange={(e) =>
                    onPatchTypography({ activeWordColor: e.target.value.toUpperCase() })
                  }
                  className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono text-[11px] text-neutral-200 uppercase">
                  {typography.activeWordColor}
                </span>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ED_TEXT_PRESETS.map((preset) => (
              <button
                key={preset.hex}
                type="button"
                onClick={() => onPatchTypography({ textColor: preset.hex })}
                title={preset.name}
                className={`w-6 h-6 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                  typography.textColor.toUpperCase() === preset.hex.toUpperCase()
                    ? 'border-white ring-1 ring-white'
                    : 'border-white/15'
                }`}
                style={{ backgroundColor: preset.hex }}
              />
            ))}
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-2.5 pt-1">
          <SliderRow
            label="حجم الخط الأساسي"
            value={typography.fontSizePx}
            min={24}
            max={120}
            step={1}
            suffix="px"
            onChange={(v) => onPatchTypography({ fontSizePx: v })}
          />
          <SliderRow
            label="معامل التكبير النسبي"
            value={typography.fontSizeScale}
            min={0.6}
            max={1.8}
            step={0.02}
            suffix="×"
            onChange={(v) => onPatchTypography({ fontSizeScale: v })}
          />
          <SliderRow
            label="وزن الخط (Weight)"
            value={typography.fontWeight}
            min={300}
            max={900}
            step={100}
            onChange={(v) => onPatchTypography({ fontWeight: v })}
          />
          <SliderRow
            label="تباعد الأحرف اللاتينية"
            value={typography.letterSpacing}
            min={-0.05}
            max={0.35}
            step={0.01}
            suffix="em"
            onChange={(v) => onPatchTypography({ letterSpacing: v })}
          />
          <SliderRow
            label="ارتفاع السطر (Line Height)"
            value={typography.lineHeight}
            min={1.0}
            max={2.2}
            step={0.05}
            onChange={(v) => onPatchTypography({ lineHeight: v })}
          />
          <SliderRow
            label="عتامة الكلمات غير النشطة"
            value={typography.dimWordOpacity}
            min={0.08}
            max={0.95}
            step={0.02}
            onChange={(v) => onPatchTypography({ dimWordOpacity: v })}
          />
          <SliderRow
            label="مقياس سطور المقاطعة (Interrupt)"
            value={typography.interruptScale}
            min={0.8}
            max={2.0}
            step={0.05}
            suffix="×"
            onChange={(v) => onPatchTypography({ interruptScale: v })}
          />
          <SliderRow
            label="نعومة حركة التمرير (Damping)"
            value={typography.scrollDamping}
            min={0.04}
            max={0.45}
            step={0.01}
            onChange={(v) => onPatchTypography({ scrollDamping: v })}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-2 text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={typography.latinUppercase}
              onChange={(e) => onPatchTypography({ latinUppercase: e.target.checked })}
              className="accent-white"
            />
            <span>أحرف لاتينية كبيرة (UPPERCASE)</span>
          </label>
          <input
            type="text"
            value={typography.interruptMarker}
            onChange={(e) => onPatchTypography({ interruptMarker: e.target.value.slice(0, 8) })}
            placeholder="علامة المقاطعة"
            className="w-20 h-7 px-2 rounded-md border border-white/12 bg-black text-base lg:text-[11px] text-white text-center"
            title="علامة المقاطعة في السطور"
          />
        </div>
      </section>

      {/* 2. Liquid Glass WebGL Lens */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-white">
            <Droplets className="w-4 h-4 text-neutral-300" />
            <span>عدسة الزجاج السائل (Liquid Glass WebGL)</span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={liquidGlass.enabled}
              onChange={(e) => onPatchLiquidGlass({ enabled: e.target.checked })}
              className="accent-white"
            />
            <span>تفعيل</span>
          </label>
        </div>

        {liquidGlass.enabled && (
          <div className="space-y-2.5">
            <SliderRow
              label="قوة الانكسار (Refraction)"
              value={liquidGlass.refractionStrength}
              min={0}
              max={2.0}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ refractionStrength: v })}
            />
            <SliderRow
              label="الزيغ اللوني (Chromatic Aberration)"
              value={liquidGlass.chromaticAberration}
              min={0}
              max={1.5}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ chromaticAberration: v })}
            />
            <SliderRow
              label="شدة اللمعان (Specular)"
              value={liquidGlass.specularIntensity}
              min={0}
              max={2.0}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ specularIntensity: v })}
            />
            <SliderRow
              label="تحدّب العدسة (Bulge)"
              value={liquidGlass.bulge}
              min={0}
              max={1.5}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ bulge: v })}
            />
            <SliderRow
              label="سماكة الحافة (Edge Thickness)"
              value={liquidGlass.edgeThickness}
              min={0}
              max={1.5}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ edgeThickness: v })}
            />
            <SliderRow
              label="سرعة التدفق السائل (Flow Speed)"
              value={liquidGlass.flowSpeed}
              min={0}
              max={3.0}
              step={0.05}
              onChange={(v) => onPatchLiquidGlass({ flowSpeed: v })}
            />
            <SliderRow
              label="سعة التموّج العضوي (Noise)"
              value={liquidGlass.noiseAmp}
              min={0}
              max={1.5}
              step={0.02}
              onChange={(v) => onPatchLiquidGlass({ noiseAmp: v })}
            />
            <SliderRow
              label="نصف قطر العدسة (Radius)"
              value={liquidGlass.radius}
              min={4}
              max={48}
              step={1}
              suffix="px"
              onChange={(v) => onPatchLiquidGlass({ radius: v })}
            />
          </div>
        )}
      </section>

      {/* 3. Optical 35mm Halation & Film Grain */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-white">
            <Aperture className="w-4 h-4 text-neutral-300" />
            <span>بصريات فيلم 35mm (Halation &amp; Grain)</span>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={optical35mm.enabled}
              onChange={(e) => onPatchOptical35mm({ enabled: e.target.checked })}
              className="accent-white"
            />
            <span>تفعيل</span>
          </label>
        </div>

        {optical35mm.enabled && (
          <div className="space-y-2.5">
            <SliderRow
              label="هالة الفيلم الحمراء (Halation)"
              value={optical35mm.halationStrength}
              min={0}
              max={1.5}
              step={0.02}
              onChange={(v) => onPatchOptical35mm({ halationStrength: v })}
            />
            <SliderRow
              label="كثافة الحبيبات (Film Grain)"
              value={optical35mm.grainIntensity}
              min={0}
              max={1.0}
              step={0.02}
              onChange={(v) => onPatchOptical35mm({ grainIntensity: v })}
            />
            <SliderRow
              label="معدل تحديث الحبيبات (Grain FPS)"
              value={optical35mm.grainFps}
              min={8}
              max={30}
              step={1}
              suffix="fps"
              onChange={(v) => onPatchOptical35mm({ grainFps: v })}
            />
            <SliderRow
              label="عتبة التوهج (Bloom Threshold)"
              value={optical35mm.bloomThreshold}
              min={0.1}
              max={0.95}
              step={0.02}
              onChange={(v) => onPatchOptical35mm({ bloomThreshold: v })}
            />
            <SliderRow
              label="عتامة الحواف (Vignette)"
              value={optical35mm.vignetteStrength}
              min={0}
              max={1.0}
              step={0.02}
              onChange={(v) => onPatchOptical35mm({ vignetteStrength: v })}
            />

            <label className="block space-y-1">
              <span className="text-[11px] text-neutral-400">نمط دمج الحبيبات (Grain Blend)</span>
              <select
                value={optical35mm.grainBlendMode}
                onChange={(e) =>
                  onPatchOptical35mm({
                    grainBlendMode: e.target.value as Optical35mmConfig['grainBlendMode'],
                  })
                }
                className="w-full h-8 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white"
              >
                <option value="overlay">Overlay</option>
                <option value="soft-light">Soft Light</option>
                <option value="screen">Screen</option>
              </select>
            </label>
          </div>
        )}
      </section>
    </div>
  );
};
