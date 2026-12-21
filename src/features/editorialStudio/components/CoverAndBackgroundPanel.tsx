import React, { useRef } from 'react';
import {
  Activity,
  Frame,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BeatFxConfig,
  BeatMethod,
  CoverConfig,
  EditorialStudioConfig,
  FadeConfig,
} from '../types/editorial.types';
import type { ManifestFrameAsset, ManifestOverlayAsset } from '../utils/assetLoader';
import { ED_BG_PRESETS } from '../utils/colorStudio';

export interface CoverAndBackgroundPanelProps {
  config: EditorialStudioConfig;
  overlays: ManifestOverlayAsset[];
  frames: ManifestFrameAsset[];
  onPatchCover: (patch: Partial<CoverConfig>) => void;
  onPatchBeatFx: (patch: Partial<BeatFxConfig>) => void;
  onPatchFade: (patch: Partial<FadeConfig>) => void;
  onUploadCoverFile: (file: File) => Promise<void>;
  onClearCover: () => void;
  onUploadCustomBgFile: (file: File) => Promise<void>;
  onClearCustomBg: () => void;
  onUploadCustomFrameFile: (file: File) => Promise<void>;
  onAutoComputeFade: () => void;
}

const BEAT_METHODS: ReadonlyArray<{ id: BeatMethod; label: string }> = [
  { id: 'bass', label: 'الجهير (Bass)' },
  { id: 'kick', label: 'الركلة (Kick)' },
  { id: 'mid', label: 'المتوسط (Mid)' },
  { id: 'treble', label: 'الحاد (Treble)' },
  { id: 'vocal', label: 'الصوت (Vocal)' },
  { id: 'full', label: 'الطيف الكامل (Full)' },
];

const OVERLAY_BLENDS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'auto', label: 'تلقائي (Auto)' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'lighten', label: 'Lighten' },
  { id: 'normal', label: 'Normal' },
];

const ZOOM_MODES: ReadonlyArray<{ id: BeatFxConfig['zoomMode']; label: string }> = [
  { id: 'unit', label: 'وحدة الغلاف كاملة' },
  { id: 'cover', label: 'داخل الغلاف فقط' },
  { id: 'pulse', label: 'نبض ناعم' },
  { id: 'kick', label: 'صدمة إيقاعية' },
  { id: 'ambient', label: 'محيطي هادئ' },
  { id: 'off', label: 'بدون تكبير' },
];

export const CoverAndBackgroundPanel: React.FC<CoverAndBackgroundPanelProps> = ({
  config,
  overlays,
  frames,
  onPatchCover,
  onPatchBeatFx,
  onPatchFade,
  onUploadCoverFile,
  onClearCover,
  onUploadCustomBgFile,
  onClearCustomBg,
  onUploadCustomFrameFile,
  onAutoComputeFade,
}) => {
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const frameInputRef = useRef<HTMLInputElement | null>(null);

  const cov = config.cover;
  const beat = config.beatFx;
  const fade = config.fade;

  return (
    <div className="space-y-5">
      {/* 1. 1:1 Cover Artwork / Video Upload */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-neutral-300" />
            <span>غلاف الأغنية 1:1 (صورة / GIF / فيديو)</span>
          </h3>
          {cov.sourceUrl && (
            <button
              type="button"
              onClick={onClearCover}
              className="inline-flex items-center gap-1 text-[11px] text-neutral-400 hover:text-red-400 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>مسح</span>
            </button>
          )}
        </div>

        <input
          ref={coverInputRef}
          type="file"
          accept="image/*,video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onUploadCoverFile(f);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          className="w-full h-9 rounded-lg border border-dashed border-white/25 bg-black hover:border-white/50 text-xs font-medium text-neutral-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{cov.sourceUrl ? 'استبدال ملف الغلاف' : 'رفع صورة / GIF / فيديو صامت'}</span>
        </button>

        {cov.sourceType === 'video' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-white/8">
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>سرعة الفيديو</span>
                <span className="tabular-nums text-white">{cov.coverVideoSpeed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={2.0}
                step={0.05}
                value={cov.coverVideoSpeed}
                onChange={(e) => onPatchCover({ coverVideoSpeed: Number(e.target.value) })}
                className="w-full accent-white h-1"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>السطوع</span>
                <span className="tabular-nums text-white">{cov.coverVideoBrightness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={cov.coverVideoBrightness}
                onChange={(e) => onPatchCover({ coverVideoBrightness: Number(e.target.value) })}
                className="w-full accent-white h-1"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>التباين</span>
                <span className="tabular-nums text-white">{cov.coverVideoContrast.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={cov.coverVideoContrast}
                onChange={(e) => onPatchCover({ coverVideoContrast: Number(e.target.value) })}
                className="w-full accent-white h-1"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>التشبع</span>
                <span className="tabular-nums text-white">{cov.coverVideoSaturation.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.0}
                max={1.8}
                step={0.05}
                value={cov.coverVideoSaturation}
                onChange={(e) => onPatchCover({ coverVideoSaturation: Number(e.target.value) })}
                className="w-full accent-white h-1"
              />
            </label>
          </div>
        )}

        {/* Song Title Below Cover */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-neutral-400">عنوان الأغنية أسفل الغلاف</label>
            {cov.songTitleBelow && (
              <button
                type="button"
                onClick={() => onPatchCover({ songTitleBelow: '' })}
                className="text-[10px] text-neutral-500 hover:text-white cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>
          <input
            type="text"
            value={cov.songTitleBelow}
            onChange={(e) => onPatchCover({ songTitleBelow: e.target.value })}
            placeholder="مثال: EDITION NO. I — NL"
            className="w-full h-8 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-white/35"
          />
        </div>
      </section>

      {/* 2. Glass / Plastic Overlays (19 HF assets) */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-neutral-300" />
          <span>الغلاف الزجاجي / البلاستيكي ({overlays.length} خامة)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={cov.overlayId}
            onChange={(e) => onPatchCover({ overlayId: e.target.value })}
            className="h-8 px-2 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white focus:outline-none focus:border-white/40"
          >
            <option value="none">بدون خامة غلاف</option>
            {overlays.map((ov) => (
              <option key={ov.id} value={ov.id}>
                {ov.label}
              </option>
            ))}
          </select>

          <select
            value={cov.overlayBlend}
            onChange={(e) => onPatchCover({ overlayBlend: e.target.value })}
            className="h-8 px-2 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white focus:outline-none focus:border-white/40"
          >
            {OVERLAY_BLENDS.map((b) => (
              <option key={b.id} value={b.id}>
                مزج: {b.label}
              </option>
            ))}
          </select>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] text-neutral-400">
            <span>شفافية الخامة</span>
            <span className="tabular-nums text-white">{Math.round(cov.overlayOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={cov.overlayOpacity}
            onChange={(e) => onPatchCover({ overlayOpacity: Number(e.target.value) })}
            className="w-full accent-white h-1"
          />
        </label>
      </section>

      {/* 3. Luxury & Physics Cover Frames */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Frame className="w-3.5 h-3.5 text-neutral-300" />
            <span>إطار مربع الغلاف 1:1 (فيزيائي / فاخر)</span>
          </h3>
          <input
            ref={frameInputRef}
            type="file"
            accept="image/png,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onUploadCustomFrameFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => frameInputRef.current?.click()}
            className="text-[11px] text-neutral-400 hover:text-white underline underline-offset-2 cursor-pointer"
          >
            رفع إطار PNG
          </button>
        </div>

        <select
          value={cov.frameId}
          onChange={(e) => onPatchCover({ frameId: e.target.value })}
          className="w-full h-8 px-2.5 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white focus:outline-none focus:border-white/40"
        >
          {frames.map((fr) => (
            <option key={fr.id} value={fr.id}>
              {fr.label}
            </option>
          ))}
        </select>

        {cov.frameId !== 'none' && (
          <div className="space-y-2.5 pt-1 border-t border-white/8">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-400">لون الإطار / التوهج</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={cov.frameColor}
                  onChange={(e) => onPatchCover({ frameColor: e.target.value })}
                  className="w-7 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                />
                <span className="text-[11px] font-mono text-neutral-300">{cov.frameColor}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>الشدة</span>
                  <span className="tabular-nums text-white">{cov.frameIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.8}
                  step={0.05}
                  value={cov.frameIntensity}
                  onChange={(e) => onPatchCover({ frameIntensity: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>السماكة</span>
                  <span className="tabular-nums text-white">{cov.frameWidth.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.4}
                  step={0.05}
                  value={cov.frameWidth}
                  onChange={(e) => onPatchCover({ frameWidth: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>التوهج</span>
                  <span className="tabular-nums text-white">{cov.frameGlow.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={cov.frameGlow}
                  onChange={(e) => onPatchCover({ frameGlow: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>سرعة الفيزياء</span>
                  <span className="tabular-nums text-white">{cov.frameSpeed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={cov.frameSpeed}
                  onChange={(e) => onPatchCover({ frameSpeed: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>الكثافة</span>
                  <span className="tabular-nums text-white">{cov.frameDensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.2}
                  step={0.05}
                  value={cov.frameDensity}
                  onChange={(e) => onPatchCover({ frameDensity: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>مدى الجدران</span>
                  <span className="tabular-nums text-white">{cov.frameWallReach.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  value={cov.frameWallReach}
                  onChange={(e) => onPatchCover({ frameWallReach: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>
            </div>
          </div>
        )}
      </section>

      {/* 4. Isolated Cover Beat FX (Avee Engine) */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-neutral-300" />
            <span>التفاعل الإيقاعي للغلاف (Beat FX)</span>
          </h3>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={beat.enabled}
              onChange={(e) => onPatchBeatFx({ enabled: e.target.checked })}
              className="accent-white"
            />
            <span>تفعيل</span>
          </label>
        </div>

        {beat.enabled && (
          <div className="space-y-2.5 pt-1 border-t border-white/8">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={beat.method}
                onChange={(e) => onPatchBeatFx({ method: e.target.value as BeatMethod })}
                className="h-8 px-2 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white"
              >
                {BEAT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={beat.zoomMode}
                onChange={(e) =>
                  onPatchBeatFx({ zoomMode: e.target.value as BeatFxConfig['zoomMode'] })
                }
                className="h-8 px-2 rounded-lg border border-white/15 bg-black text-base lg:text-xs text-white"
              >
                {ZOOM_MODES.map((zm) => (
                  <option key={zm.id} value={zm.id}>
                    {zm.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>الحساسية</span>
                  <span className="tabular-nums text-white">{beat.sensitivity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={beat.sensitivity}
                  onChange={(e) => onPatchBeatFx({ sensitivity: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>قوة التكبير</span>
                  <span className="tabular-nums text-white">{Math.round(beat.zoomStrength * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.4}
                  step={0.01}
                  value={beat.zoomStrength}
                  onChange={(e) => onPatchBeatFx({ zoomStrength: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>وهج الهالة</span>
                  <span className="tabular-nums text-white">{beat.glowStrength.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={beat.glowStrength}
                  onChange={(e) => onPatchBeatFx({ glowStrength: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>الاهتزاز (Shake)</span>
                  <span className="tabular-nums text-white">{beat.shakeStrength.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={beat.shakeStrength}
                  onChange={(e) => onPatchBeatFx({ shakeStrength: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>نبض الألوان</span>
                  <span className="tabular-nums text-white">{beat.colorPulse.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={beat.colorPulse}
                  onChange={(e) => onPatchBeatFx({ colorPulse: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-400">
                  <span>قوة الصدمة (Punch)</span>
                  <span className="tabular-nums text-white">{beat.punch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={beat.punch}
                  onChange={(e) => onPatchBeatFx({ punch: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-400">لون هالة الإيقاع</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={beat.glowColor}
                  onChange={(e) => onPatchBeatFx({ glowColor: e.target.value })}
                  className="w-7 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                />
                <span className="text-[11px] font-mono text-neutral-300">{beat.glowColor}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 5. Background Texture & Color */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <h3 className="text-xs font-bold text-white">الخلفية والظل</h3>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'cover_blur', label: 'غلاف مموّه' },
              { id: 'solid', label: 'لون صلب' },
              { id: 'custom_image', label: 'صورة مخصصة' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPatchCover({ bgTextureMode: opt.id })}
              className={`h-8 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                cov.bgTextureMode === opt.id
                  ? 'bg-white text-black border-white'
                  : 'bg-black text-neutral-400 border-white/12 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {cov.bgTextureMode === 'custom_image' && (
          <div className="flex items-center gap-2">
            <input
              ref={bgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUploadCustomBgFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="flex-1 h-8 rounded-lg border border-dashed border-white/20 bg-black text-xs text-neutral-200 hover:border-white/40 cursor-pointer"
            >
              {cov.customBgImageUrl ? 'تغيير صورة الخلفية' : 'اختيار صورة خلفية'}
            </button>
            {cov.customBgImageUrl && (
              <button
                type="button"
                onClick={onClearCustomBg}
                className="h-8 px-2.5 rounded-lg border border-white/15 text-[11px] text-neutral-400 hover:text-red-400 cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-400">لون الخلفية الأساسي</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={cov.bgBaseColor}
                onChange={(e) => onPatchCover({ bgBaseColor: e.target.value })}
                className="w-7 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
              />
              <span className="text-[11px] font-mono text-neutral-300">{cov.bgBaseColor}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ED_BG_PRESETS.map((p) => (
              <button
                key={p.hex}
                type="button"
                title={p.name}
                onClick={() => onPatchCover({ bgBaseColor: p.hex })}
                className={`w-5 h-5 rounded-md border cursor-pointer ${
                  cov.bgBaseColor.toUpperCase() === p.hex.toUpperCase()
                    ? 'border-white ring-1 ring-white'
                    : 'border-white/25'
                }`}
                style={{ backgroundColor: p.hex }}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="space-y-1">
            <div className="flex justify-between text-[10px] text-neutral-400">
              <span>تمويه</span>
              <span className="tabular-nums text-white">{cov.bgBlurPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={2}
              value={cov.bgBlurPx}
              onChange={(e) => onPatchCover({ bgBlurPx: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[10px] text-neutral-400">
              <span>شفافية</span>
              <span className="tabular-nums text-white">{Math.round(cov.bgTextureOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={cov.bgTextureOpacity}
              onChange={(e) => onPatchCover({ bgTextureOpacity: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between text-[10px] text-neutral-400">
              <span>ظل الغلاف</span>
              <span className="tabular-nums text-white">{cov.coverShadowStrength.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.8}
              step={0.1}
              value={cov.coverShadowStrength}
              onChange={(e) => onPatchCover({ coverShadowStrength: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>
        </div>
      </section>

      {/* 6. Intro & Split-Screen Shift State Machine */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white">حركة الانزياح (Intro &amp; Split-Screen)</h3>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cov.autoVocalEntry}
              onChange={(e) => onPatchCover({ autoVocalEntry: e.target.checked })}
              className="accent-white"
            />
            <span>تلقائي من أول كلمة</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>بداية الظهور (ث)</span>
              <span className="tabular-nums text-white">{cov.tIntro.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.1}
              value={cov.tIntro}
              onChange={(e) => onPatchCover({ tIntro: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>مدة التمركز (ث)</span>
              <span className="tabular-nums text-white">{cov.tCenterHold.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={5}
              step={0.1}
              value={cov.tCenterHold}
              onChange={(e) => onPatchCover({ tCenterHold: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>

          {!cov.autoVocalEntry && (
            <label className="space-y-1">
              <div className="flex justify-between text-[11px] text-neutral-400">
                <span>دخول الغناء (ث)</span>
                <span className="tabular-nums text-white">{cov.tVocalEntry.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={0.1}
                value={cov.tVocalEntry}
                onChange={(e) => onPatchCover({ tVocalEntry: Number(e.target.value) })}
                className="w-full accent-white h-1"
              />
            </label>
          )}

          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>مدة الانزياح (ms)</span>
              <span className="tabular-nums text-white">{cov.shiftDurationMs}ms</span>
            </div>
            <input
              type="range"
              min={200}
              max={2000}
              step={50}
              value={cov.shiftDurationMs}
              onChange={(e) => onPatchCover({ shiftDurationMs: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>مقياس الغلاف</span>
              <span className="tabular-nums text-white">{cov.coverScale.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.15}
              step={0.02}
              value={cov.coverScale}
              onChange={(e) => onPatchCover({ coverScale: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between text-[11px] text-neutral-400">
              <span>ارتكاز الغلاف X%</span>
              <span className="tabular-nums text-white">{cov.coverAnchorX}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={86}
              step={1}
              value={cov.coverAnchorX}
              onChange={(e) => onPatchCover({ coverAnchorX: Number(e.target.value) })}
              className="w-full accent-white h-1"
            />
          </label>
        </div>
      </section>

      {/* 7. Master Fade In / Fade Out & Outro Signature */}
      <section className="rounded-xl border border-white/10 bg-[#09090b] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-neutral-300" />
            <span>تلاشي الدخول والخروج وتوقيع الخاتمة</span>
          </h3>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={fade.enabled}
              onChange={(e) => onPatchFade({ enabled: e.target.checked })}
              className="accent-white"
            />
            <span>تفعيل</span>
          </label>
        </div>

        {fade.enabled && (
          <div className="space-y-2.5 pt-1 border-t border-white/8">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fade.autoDurationFromLyrics}
                  onChange={(e) => {
                    onPatchFade({ autoDurationFromLyrics: e.target.checked });
                    if (e.target.checked) onAutoComputeFade();
                  }}
                  className="accent-white"
                />
                <span>مدة ذكية تلقائية حسب الكلمات</span>
              </label>
              <button
                type="button"
                onClick={onAutoComputeFade}
                className="text-[11px] text-neutral-300 hover:text-white underline underline-offset-2 cursor-pointer"
              >
                احسب الآن
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-neutral-400">
                  <span>Fade In</span>
                  <span className="tabular-nums text-white">{fade.fadeInSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.1}
                  value={fade.fadeInSec}
                  onChange={(e) =>
                    onPatchFade({ fadeInSec: Number(e.target.value), autoDurationFromLyrics: false })
                  }
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-neutral-400">
                  <span>Fade Out</span>
                  <span className="tabular-nums text-white">{fade.fadeOutSec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.1}
                  value={fade.fadeOutSec}
                  onChange={(e) =>
                    onPatchFade({ fadeOutSec: Number(e.target.value), autoDurationFromLyrics: false })
                  }
                  className="w-full accent-white h-1"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] text-neutral-400">
                  <span>بلور البداية</span>
                  <span className="tabular-nums text-white">{fade.fadeInBlurPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  step={2}
                  value={fade.fadeInBlurPx}
                  onChange={(e) => onPatchFade({ fadeInBlurPx: Number(e.target.value) })}
                  className="w-full accent-white h-1"
                />
              </label>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-neutral-400">نص توقيع الخاتمة (Outro)</label>
              <input
                type="text"
                value={fade.outroSignature}
                onChange={(e) => onPatchFade({ outroSignature: e.target.value })}
                placeholder="Nordine GB"
                className="w-full h-8 px-2.5 rounded-lg border border-white/12 bg-black text-base lg:text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:border-white/35"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
