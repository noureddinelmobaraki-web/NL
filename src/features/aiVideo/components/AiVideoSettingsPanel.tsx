import React from 'react';
import {
  Clock,
  Sliders,
  Volume2,
  Maximize2,
  Hash,
  Camera,
  Sparkles,
  Gauge,
  Sun,
  Palette,
  Layers,
} from 'lucide-react';
import type {
  AiVideoAspectRatio,
  AiVideoCameraPreset,
  AiVideoModelSpec,
  AiVideoRelightLookId,
  AiVideoSubWindowId,
} from '../types/aiVideo.types';

export interface AiVideoSettingsPanelProps {
  selectedModel: AiVideoModelSpec;
  activeWindowKey?: AiVideoSubWindowId;
  aspectRatio: AiVideoAspectRatio;
  onChangeAspectRatio: (ar: AiVideoAspectRatio) => void;
  durationSec: number;
  onChangeDurationSec: (sec: number) => void;
  steps: number;
  onChangeSteps: (s: number) => void;
  syncAudio: boolean;
  onChangeSyncAudio: (v: boolean) => void;
  seedInput: string;
  onChangeSeedInput: (v: string) => void;
  cameraLoraPreset?: AiVideoCameraPreset;
  onChangeCameraLoraPreset?: (preset: AiVideoCameraPreset) => void;
  // Part 3 specialty controls
  upscaleFactor?: 2 | 4 | 8;
  onChangeUpscaleFactor?: (factor: 2 | 4 | 8) => void;
  targetFps?: 24 | 60 | 120;
  onChangeTargetFps?: (fps: 24 | 60 | 120) => void;
  deblurStrength?: number;
  onChangeDeblurStrength?: (v: number) => void;
  colorizeVintage?: boolean;
  onChangeColorizeVintage?: (v: boolean) => void;
  chunkSizeSec?: 10 | 20 | 30;
  onChangeChunkSizeSec?: (sec: 10 | 20 | 30) => void;
  azimuth?: number;
  onChangeAzimuth?: (deg: number) => void;
  elevation?: number;
  onChangeElevation?: (deg: number) => void;
  hardness?: number;
  onChangeHardness?: (v: number) => void;
  relightLook?: AiVideoRelightLookId;
  onChangeRelightLook?: (look: AiVideoRelightLookId) => void;
}

const ASPECT_OPTIONS: Array<{ id: AiVideoAspectRatio; label: string }> = [
  { id: '16:9', label: '16:9 سينمائي عريض' },
  { id: '9:16', label: '9:16 ريلز / شورتس' },
  { id: '1:1', label: '1:1 مربع' },
];

export const CAMERA_MOVEMENT_PRESETS: readonly {
  id: AiVideoCameraPreset;
  labelAr: string;
}[] = [
  { id: 'Dolly In', labelAr: 'Dolly In (اقتراب)' },
  { id: 'Dolly Out', labelAr: 'Dolly Out (ابتعاد)' },
  { id: 'Pan Left', labelAr: 'Pan Left (مسح يسار)' },
  { id: 'Pan Right', labelAr: 'Pan Right (مسح يمين)' },
  { id: 'Tilt Up', labelAr: 'Tilt Up (إمالة للأعلى)' },
  { id: 'Orbit', labelAr: 'Orbit (التفاف 360°)' },
];

export const VIDEO_RELIGHT_LOOKS: readonly {
  id: AiVideoRelightLookId;
  labelAr: string;
}[] = [
  { id: 'golden_hour', labelAr: 'الساعة الذهبية' },
  { id: 'cyberpunk_neon', labelAr: 'نيون سايبربانك' },
  { id: 'studio_softbox', labelAr: 'سوفت بوكس استوديو' },
  { id: 'moonlit_noir', labelAr: 'قمر نوار سينمائي' },
  { id: 'sunset_rim', labelAr: 'إضاءة حافة غروب' },
  { id: 'rainy_street', labelAr: 'شارع ممطر ليلي' },
  { id: 'warm_candle', labelAr: 'دفء شموع كلاسيكي' },
  { id: 'arctic_frost', labelAr: 'صقيع قطبي بارد' },
  { id: 'desert_noon', labelAr: 'شمس صحراء حادة' },
  { id: 'emerald_forest', labelAr: 'غابة زمردية' },
  { id: 'stage_spotlight', labelAr: 'كشاف مسرحي' },
  { id: 'film_amber', labelAr: 'فيلم عنبري دافئ' },
];

export const AiVideoSettingsPanel: React.FC<AiVideoSettingsPanelProps> = ({
  selectedModel,
  activeWindowKey = 'generate',
  aspectRatio,
  onChangeAspectRatio,
  durationSec,
  onChangeDurationSec,
  steps,
  onChangeSteps,
  syncAudio,
  onChangeSyncAudio,
  seedInput,
  onChangeSeedInput,
  cameraLoraPreset = 'Dolly In',
  onChangeCameraLoraPreset,
  upscaleFactor = 4,
  onChangeUpscaleFactor,
  targetFps = 60,
  onChangeTargetFps,
  deblurStrength = 0.55,
  onChangeDeblurStrength,
  colorizeVintage = false,
  onChangeColorizeVintage,
  chunkSizeSec = 20,
  onChangeChunkSizeSec,
  azimuth = 45,
  onChangeAzimuth,
  elevation = 25,
  onChangeElevation,
  hardness = 0.65,
  onChangeHardness,
  relightLook = 'golden_hour',
  onChangeRelightLook,
}) => {
  const showCameraControlPresets =
    selectedModel.id === 'ltx_2_camera_dolly' ||
    selectedModel.supportedModes.includes('camera_control');

  const showUpscaleControls =
    activeWindowKey === 'upscale_vfi' || selectedModel.subWindow === 'upscale_vfi';

  const showRelightControls =
    activeWindowKey === 'relight_foley' ||
    selectedModel.id === 'ltx2_video_relight' ||
    selectedModel.subWindow === 'relight_foley';

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 space-y-3.5 text-xs">
      {/* Upscale & VFI Specialty Panel */}
      {showUpscaleControls && (
        <div className="p-3.5 rounded-xl border border-indigo-400/30 bg-indigo-950/25 space-y-3">
          <div className="flex items-center justify-between gap-2 font-bold text-indigo-200">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
              <span>إعدادات ترقية الدقة والفريمات والترميم (4K / 120fps / Deblur):</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Upscale Factor */}
            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="text-[11px] font-bold text-white/80">معامل التكبير</div>
              <div className="grid grid-cols-3 gap-1.5">
                {([2, 4, 8] as const).map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => onChangeUpscaleFactor?.(factor)}
                    className={`h-8 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      upscaleFactor === factor
                        ? 'border-indigo-400 bg-indigo-500/30 text-white'
                        : 'border-white/10 bg-black/40 text-white/65 hover:text-white'
                    }`}
                  >
                    {factor}×
                  </button>
                ))}
              </div>
            </div>

            {/* Target FPS */}
            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white/80">
                <Gauge className="w-3 h-3 text-emerald-300" />
                <span>معدل الفريمات المستهدف</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([24, 60, 120] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onChangeTargetFps?.(fps)}
                    className={`h-8 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      targetFps === fps
                        ? 'border-emerald-400 bg-emerald-500/25 text-white'
                        : 'border-white/10 bg-black/40 text-white/65 hover:text-white'
                    }`}
                  >
                    {fps}fps
                  </button>
                ))}
              </div>
            </div>

            {/* Chunk Size */}
            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white/80">
                <Layers className="w-3 h-3 text-sky-300" />
                <span>طول الشريحة (Chunk)</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([10, 20, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChangeChunkSizeSec?.(sec)}
                    className={`h-8 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                      chunkSizeSec === sec
                        ? 'border-sky-400 bg-sky-500/25 text-white'
                        : 'border-white/10 bg-black/40 text-white/65 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            {/* Deblur + Colorize Vintage */}
            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-white/80">
                <label htmlFor="nl-aivideo-deblur-range">حدة إزالة الضباب (Deblur)</label>
                <span className="text-indigo-200">{Math.round(deblurStrength * 100)}%</span>
              </div>
              <input
                id="nl-aivideo-deblur-range"
                aria-label="حدة إزالة الضباب (Deblur)"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={deblurStrength}
                onChange={(e) => onChangeDeblurStrength?.(Number(e.target.value))}
                className="w-full accent-indigo-400 cursor-pointer"
              />
              <label className="flex items-center justify-between gap-2 cursor-pointer pt-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <Palette className="w-3 h-3" />
                  <span>تلوين أفلام قديمة (Colorize)</span>
                </span>
                <input
                  type="checkbox"
                  checked={colorizeVintage}
                  onChange={(e) => onChangeColorizeVintage?.(e.target.checked)}
                  className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 3D Spherical Light & 12 Relight Looks Panel */}
      {showRelightControls && (
        <div className="p-3.5 rounded-xl border border-amber-400/30 bg-amber-950/20 space-y-3">
          <div className="flex items-center justify-between gap-2 font-bold text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              <span>التحكم الكروي بالإضاءة الثلاثية و12 طابع إضاءة سينمائي:</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-white/80">
                <span>زاوية الدوران (Azimuth)</span>
                <span className="text-amber-200">{azimuth}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={azimuth}
                onChange={(e) => onChangeAzimuth?.(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-white/80">
                <span>زاوية الارتفاع (Elevation)</span>
                <span className="text-amber-200">{elevation}°</span>
              </div>
              <input
                type="range"
                min={-30}
                max={90}
                step={5}
                value={elevation}
                onChange={(e) => onChangeElevation?.(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="p-2.5 rounded-xl border border-white/10 bg-black/35 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-white/80">
                <span>صلابة الظل (Hardness)</span>
                <span className="text-amber-200">{Math.round(hardness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={hardness}
                onChange={(e) => onChangeHardness?.(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {VIDEO_RELIGHT_LOOKS.map((look) => {
              const active = relightLook === look.id;
              return (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => onChangeRelightLook?.(look.id)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/30 text-white'
                      : 'border-white/10 bg-black/40 text-white/70 hover:text-white'
                  }`}
                >
                  {look.labelAr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Camera Control Preset Pills when ltx_2_camera_dolly is selected */}
      {showCameraControlPresets && (
        <div className="p-3 rounded-xl border border-amber-400/30 bg-amber-950/20 space-y-2">
          <div className="flex items-center justify-between gap-2 font-bold text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span>حركة الكاميرا السينمائية (Camera Control LoRA Presets):</span>
            </span>
            <span className="text-[11px] text-amber-300/80" dir="ltr">
              {cameraLoraPreset}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {CAMERA_MOVEMENT_PRESETS.map((preset) => {
              const active = cameraLoraPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeCameraLoraPreset?.(preset.id)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/30 text-white shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                      : 'border-white/10 bg-black/40 text-white/70 hover:text-white'
                  }`}
                >
                  {preset.labelAr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Aspect Ratio */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-white/85">
            <Maximize2 className="w-3.5 h-3.5 text-indigo-300" />
            <span>أبعاد الكادر (Aspect Ratio):</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {ASPECT_OPTIONS.map((ar) => (
              <button
                key={ar.id}
                type="button"
                onClick={() => onChangeAspectRatio(ar.id)}
                className={`h-8 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                  aspectRatio === ar.id
                    ? 'border-indigo-400 bg-indigo-500/25 text-white'
                    : 'border-white/10 bg-black/30 text-white/65 hover:text-white'
                }`}
              >
                {ar.id}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Slider */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center justify-between font-bold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-300" />
              <span>مدة الفيديو:</span>
            </span>
            <span className="text-indigo-200">{durationSec} ثوانٍ</span>
          </div>
          <input
            type="range"
            min={3}
            max={selectedModel.maxDurationSec}
            step={1}
            value={Math.min(durationSec, selectedModel.maxDurationSec)}
            onChange={(e) => onChangeDurationSec(Number(e.target.value))}
            className="w-full accent-indigo-400 cursor-pointer"
          />
        </div>

        {/* Steps Slider */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-2">
          <div className="flex items-center justify-between font-bold text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-rose-300" />
              <span>خطوات الرندرة (Steps):</span>
            </span>
            <span className="text-rose-200">{steps}</span>
          </div>
          <input
            type="range"
            min={selectedModel.minSteps}
            max={selectedModel.maxSteps}
            step={1}
            value={steps}
            onChange={(e) => onChangeSteps(Number(e.target.value))}
            className="w-full accent-rose-400 cursor-pointer"
          />
        </div>

        {/* Sync Audio & Seed */}
        <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] flex flex-col justify-between gap-2">
          {selectedModel.syncAudio && (
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-1.5 font-bold text-white/85">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>توليد صوت متزامن:</span>
              </span>
              <input
                type="checkbox"
                checked={syncAudio}
                onChange={(e) => onChangeSyncAudio(e.target.checked)}
                className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
              />
            </label>
          )}

          <div className="flex items-center gap-2">
            <Hash className="w-3.5 h-3.5 text-white/50 shrink-0" />
            <input
              type="text"
              value={seedInput}
              onChange={(e) => onChangeSeedInput(e.target.value)}
              placeholder="البذرة (Seed عشوائي)"
              className="w-full h-11 sm:h-7 px-2.5 rounded-lg border border-white/10 bg-black/40 text-base sm:text-[11px] text-white placeholder:text-white/40 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

