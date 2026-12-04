/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Category-aware Exhaustive Format Selector, Local/Cloud Mode Switcher,
 * and Basic + Collapsible Advanced Settings Panel for NL Universal Converter Studio.
 */

import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  FileCode2,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  Music,
  Play,
  RotateCw,
  SlidersHorizontal,
  VolumeX,
} from 'lucide-react';
import {
  AUDIO_TARGET_OPTIONS,
  DATA_FORMAT_IDS,
  IMAGE_TARGET_OPTIONS,
  SUBTITLE_FORMAT_IDS,
  VIDEO_TARGET_OPTIONS,
  type AudioConversionOptions,
  type ConverterCategory,
  type ConverterProcessingMode,
  type ImageConversionOptions,
  type ImageCropAspect,
  type ImageIcoSize,
  type ImageResizeMode,
  type SubtitleDataConversionOptions,
  type SubtitleDataTargetFormat,
  type SubtitleFpsConvert,
  type VideoConversionOptions,
  type VideoFpsPreset,
  type VideoQualityPreset,
  type VideoReencodeMode,
  type VideoResolutionPreset,
} from '../converter.types';

export interface ConverterFormatControlsProps {
  activeCategory: ConverterCategory;
  categoryCounts: Record<ConverterCategory, number>;
  onSelectCategory: (cat: ConverterCategory) => void;
  processingMode: ConverterProcessingMode;
  onChangeProcessingMode: (mode: ConverterProcessingMode) => void;
  videoOptions: VideoConversionOptions;
  onChangeVideoOptions: (next: VideoConversionOptions) => void;
  audioOptions: AudioConversionOptions;
  onChangeAudioOptions: (next: AudioConversionOptions) => void;
  imageOptions: ImageConversionOptions;
  onChangeImageOptions: (next: ImageConversionOptions) => void;
  subtitleDataOptions: SubtitleDataConversionOptions;
  onChangeSubtitleDataOptions: (next: SubtitleDataConversionOptions) => void;
  hasSubtitleFiles: boolean;
  isConverting: boolean;
  onStartBatchConvert: () => void;
}

const DATA_FORMAT_HINTS: Record<SubtitleDataTargetFormat, string> = {
  srt: 'SubRip',
  vtt: 'WebVTT',
  ass: 'Advanced SubStation',
  lrc: 'كلمات متزامنة',
  sbv: 'YouTube SBV',
  txt: 'نص عادي',
  json: 'JSON منسق',
  jsonl: 'JSON Lines',
  csv: 'جدول CSV',
  tsv: 'جدول TSV',
  yaml: 'YAML',
  xml: 'XML',
  toml: 'TOML',
  ini: 'ملف إعدادات INI',
  md: 'Markdown / جدول',
  html: 'صفحة / جدول HTML',
  rtf: 'مستند RTF لـ Word',
  pdf: 'مستند PDF',
};

export function ConverterFormatControls({
  activeCategory,
  categoryCounts,
  onSelectCategory,
  processingMode,
  onChangeProcessingMode,
  videoOptions,
  onChangeVideoOptions,
  audioOptions,
  onChangeAudioOptions,
  imageOptions,
  onChangeImageOptions,
  subtitleDataOptions,
  onChangeSubtitleDataOptions,
  hasSubtitleFiles,
  isConverting,
  onStartBatchConvert,
}: ConverterFormatControlsProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const categories: Array<{ id: ConverterCategory; label: string; Icon: typeof Film }> = [
    { id: 'video', label: 'فيديو', Icon: Film },
    { id: 'audio', label: 'صوت', Icon: Music },
    { id: 'image', label: 'صور', Icon: ImageIcon },
    { id: 'subtitle_data', label: 'ترجمة وبيانات', Icon: FileCode2 },
  ];

  const availableCategories = categories.filter((c) => categoryCounts[c.id] > 0);
  const visibleTabs = availableCategories.length > 0 ? availableCategories : categories;

  const isVideoFramesTarget =
    videoOptions.target === 'frames_png' ||
    videoOptions.target === 'frames_jpg' ||
    videoOptions.target === 'frames_webp';
  const isVideoAudioExtract = [
    'mp3',
    'wav',
    'm4a',
    'aac',
    'ogg',
    'opus',
    'flac',
    'aiff',
    'm4r',
  ].includes(videoOptions.target);

  const videoGroups = Array.from(new Set(VIDEO_TARGET_OPTIONS.map((o) => o.group || 'أخرى')));
  const audioGroups = Array.from(new Set(AUDIO_TARGET_OPTIONS.map((o) => o.group || 'أخرى')));
  const imageGroups = Array.from(new Set(IMAGE_TARGET_OPTIONS.map((o) => o.group || 'أخرى')));

  return (
    <section className="rounded-2xl border border-white/10 bg-[#09090b] p-4 sm:p-5 space-y-5">
      {/* Top Bar: Category Tabs + Local/Cloud Switch + Start CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleTabs.map(({ id, label, Icon }) => {
            const active = activeCategory === id;
            const count = categoryCounts[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCategory(id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-black'
                    : 'border border-white/10 bg-black text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
                {count > 0 ? (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-black/70' : 'text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Local vs Cloud Processing Mode Toggle */}
          <div
            className="inline-flex rounded-xl border border-white/10 bg-black p-0.5 text-xs"
            role="group"
            aria-label="وضع المعالجة"
          >
            <button
              type="button"
              onClick={() => onChangeProcessingMode('local')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                processingMode === 'local'
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
              title="تحويل خاص داخل متصفحك بدون رفع الملفات"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>محلي</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeProcessingMode('cloud')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                processingMode === 'cloud'
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
              title="معالجة سحابية عالية السرعة للملفات الكبيرة ومستندات Office"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>سحابي فائق</span>
            </button>
          </div>

          <button
            type="button"
            data-nl-action="converter.start"
            disabled={isConverting || categoryCounts[activeCategory] === 0}
            onClick={onStartBatchConvert}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>
              {isConverting
                ? 'جاري التحويل...'
                : processingMode === 'cloud'
                  ? `بدء التحويل السحابي (${categoryCounts[activeCategory]})`
                  : `بدء التحويل (${categoryCounts[activeCategory]})`}
            </span>
          </button>
        </div>
      </div>

      {/* ==================== VIDEO OPTIONS ==================== */}
      {activeCategory === 'video' ? (
        <div className="space-y-4">
          {/* Format Matrix Grouped */}
          <div className="space-y-3">
            {videoGroups.map((groupName) => (
              <div key={groupName}>
                <div className="mb-1.5 text-[11px] font-medium text-zinc-400">{groupName}</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6">
                  {VIDEO_TARGET_OPTIONS.filter((o) => (o.group || 'أخرى') === groupName).map(
                    (opt) => {
                      const active = videoOptions.target === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeVideoOptions({ ...videoOptions, target: opt.id })
                          }
                          className={`rounded-xl border px-2.5 py-2 text-right transition ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/10 bg-black text-zinc-200 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          {opt.hint ? (
                            <div
                              className={`mt-0.5 truncate text-[10px] ${
                                active ? 'text-black/70' : 'text-zinc-500'
                              }`}
                            >
                              {opt.hint}
                            </div>
                          ) : null}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Video Basic Controls */}
          {!isVideoFramesTarget && !isVideoAudioExtract ? (
            <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Reencode Mode */}
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">نمط المعالجة</span>
                <select
                  value={videoOptions.reencodeMode}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      reencodeMode: e.target.value as VideoReencodeMode,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                >
                  <option value="auto">تلقائي ذكي</option>
                  <option value="force_reencode">إعادة ترميز كاملة (مضمون)</option>
                  <option value="fast_remux">نسخ مباشر بدون إعادة ضغط</option>
                </select>
              </label>

              {/* Resolution */}
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">الدقة (Resolution)</span>
                <select
                  value={videoOptions.resolution}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      resolution: e.target.value as VideoResolutionPreset,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                >
                  <option value="original">الأصلية</option>
                  <option value="2160p">4K (2160p)</option>
                  <option value="1440p">2K (1440p)</option>
                  <option value="1080p">Full HD (1080p)</option>
                  <option value="720p">HD (720p)</option>
                  <option value="480p">SD (480p)</option>
                  <option value="360p">خفيف (360p)</option>
                  <option value="custom">مخصص (عرض × ارتفاع)</option>
                </select>
              </label>

              {/* FPS */}
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">معدل الإطارات (FPS)</span>
                <select
                  value={String(videoOptions.fps)}
                  onChange={(e) => {
                    const v = e.target.value;
                    const parsed: VideoFpsPreset =
                      v === 'original' || v === 'custom' ? v : (Number(v) as VideoFpsPreset);
                    onChangeVideoOptions({ ...videoOptions, fps: parsed });
                  }}
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                >
                  <option value="original">الأصلي</option>
                  <option value="60">60 إطار/ث</option>
                  <option value="50">50 إطار/ث</option>
                  <option value="30">30 إطار/ث</option>
                  <option value="25">25 إطار/ث (PAL)</option>
                  <option value="24">24 إطار/ث (سينمائي)</option>
                  <option value="15">15 إطار/ث (خفيف)</option>
                  <option value="12">12 إطار/ث</option>
                  <option value="10">10 إطارات/ث</option>
                  <option value="custom">مخصص...</option>
                </select>
              </label>

              {/* Quality */}
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">مستوى الجودة والضغط</span>
                <select
                  value={videoOptions.quality}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      quality: e.target.value as VideoQualityPreset,
                    })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
                >
                  <option value="lossless_near">شبه بدون فقدان (CRF 17)</option>
                  <option value="high">جودة عالية (CRF 20)</option>
                  <option value="balanced">متوازن (CRF 24)</option>
                  <option value="compact">مضغوط (CRF 29)</option>
                  <option value="tiny">أصغر حجم ممكن (CRF 34)</option>
                </select>
              </label>
            </div>
          ) : null}

          {/* Custom Resolution / Custom FPS inline row */}
          {videoOptions.resolution === 'custom' || videoOptions.fps === 'custom' ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/60 p-3">
              {videoOptions.resolution === 'custom' ? (
                <>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <span>العرض:</span>
                    <input
                      type="number"
                      min={64}
                      max={7680}
                      placeholder="1280"
                      value={videoOptions.customWidth || ''}
                      onChange={(e) =>
                        onChangeVideoOptions({ ...videoOptions, customWidth: e.target.value })
                      }
                      className="w-24 rounded-lg border border-white/15 bg-black px-2 py-1 text-xs text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <span>الارتفاع:</span>
                    <input
                      type="number"
                      min={64}
                      max={4320}
                      placeholder="720"
                      value={videoOptions.customHeight || ''}
                      onChange={(e) =>
                        onChangeVideoOptions({ ...videoOptions, customHeight: e.target.value })
                      }
                      className="w-24 rounded-lg border border-white/15 bg-black px-2 py-1 text-xs text-white font-mono"
                    />
                  </label>
                </>
              ) : null}
              {videoOptions.fps === 'custom' ? (
                <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <span>FPS مخصص:</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    step={0.5}
                    placeholder="24"
                    value={videoOptions.customFps || ''}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, customFps: e.target.value })
                    }
                    className="w-24 rounded-lg border border-white/15 bg-black px-2 py-1 text-xs text-white font-mono"
                  />
                </label>
              ) : null}
            </div>
          ) : null}

          {/* Frame Extraction Mode */}
          {isVideoFramesTarget ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/60 p-3">
              <span className="text-xs text-zinc-400">نمط التقاط الإطارات:</span>
              {(['1fps', 'custom', 'keyframes'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeVideoOptions({ ...videoOptions, frameMode: mode })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    videoOptions.frameMode === mode
                      ? 'bg-white text-black'
                      : 'border border-white/10 bg-black text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {mode === '1fps'
                    ? 'إطار كل ثانية (1 FPS)'
                    : mode === 'custom'
                      ? 'معدل مخصص'
                      : 'الإطارات المفتاحية فقط (Keyframes)'}
                </button>
              ))}
              {videoOptions.frameMode === 'custom' ? (
                <input
                  type="number"
                  min={0.1}
                  max={30}
                  step={0.5}
                  value={videoOptions.customFrameFps || '2'}
                  onChange={(e) =>
                    onChangeVideoOptions({ ...videoOptions, customFrameFps: e.target.value })
                  }
                  className="w-20 rounded-lg border border-white/15 bg-black px-2 py-1 text-xs font-mono text-white"
                  placeholder="2"
                />
              ) : null}
            </div>
          ) : null}

          {/* Collapsible Advanced Video Settings */}
          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>إعدادات متقدمة (القص، السرعة، الدوران، معدل البت، الميتاداتا)</span>
              {advancedOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {advancedOpen ? (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-black/50 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">بداية القص (ثانية أو 00:01:30)</span>
                  <input
                    type="text"
                    placeholder="00:00:00"
                    value={videoOptions.trimStartSec}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, trimStartSec: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">نهاية القص (ثانية أو 00:02:00)</span>
                  <input
                    type="text"
                    placeholder="النهاية"
                    value={videoOptions.trimEndSec}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, trimEndSec: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">
                    سرعة الفيديو ({videoOptions.speed}x)
                  </span>
                  <select
                    value={String(videoOptions.speed)}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, speed: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-white"
                  >
                    <option value="0.25">0.25x (بطيء جداً)</option>
                    <option value="0.5">0.5x (بطيء)</option>
                    <option value="0.75">0.75x</option>
                    <option value="1">1x (عادي)</option>
                    <option value="1.25">1.25x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2">2x (سريع)</option>
                    <option value="4">4x (تايم لابس)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">معدل بت الصوت</span>
                  <select
                    value={String(videoOptions.audioBitrateKbps || 128)}
                    onChange={(e) =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        audioBitrateKbps: Number(e.target.value) as 64 | 96 | 128 | 192 | 256 | 320,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-white"
                  >
                    <option value="64">64 kbps</option>
                    <option value="96">96 kbps</option>
                    <option value="128">128 kbps</option>
                    <option value="192">192 kbps</option>
                    <option value="256">256 kbps</option>
                    <option value="320">320 kbps</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">معدل بت فيديو مخصص (kbps)</span>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    placeholder="تلقائي (CRF)"
                    value={videoOptions.customBitrateKbps || ''}
                    onChange={(e) =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        customBitrateKbps: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        rotateDeg: (((videoOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-zinc-200 hover:border-white/35"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>تدوير ({videoOptions.rotateDeg}°)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, flipH: !videoOptions.flipH })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                      videoOptions.flipH
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    <span>قلب أفقي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, flipV: !videoOptions.flipV })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                      videoOptions.flipV
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
                    }`}
                  >
                    <FlipVertical2 className="h-3.5 w-3.5" />
                    <span>قلب عمودي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, muteAudio: !videoOptions.muteAudio })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                      videoOptions.muteAudio
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
                    }`}
                  >
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>كتم الصوت</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        stripMetadata: !videoOptions.stripMetadata,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                      videoOptions.stripMetadata
                        ? 'border-white bg-white text-black'
                        : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
                    }`}
                  >
                    <span>مسح البيانات الوصفية</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ==================== AUDIO OPTIONS ==================== */}
      {activeCategory === 'audio' ? (
        <div className="space-y-4">
          <div className="space-y-3">
            {audioGroups.map((groupName) => (
              <div key={groupName}>
                <div className="mb-1.5 text-[11px] font-medium text-zinc-400">{groupName}</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6">
                  {AUDIO_TARGET_OPTIONS.filter((o) => (o.group || 'أخرى') === groupName).map(
                    (opt) => {
                      const active = audioOptions.target === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeAudioOptions({ ...audioOptions, target: opt.id })}
                          className={`rounded-xl border px-2.5 py-2 text-right transition ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/10 bg-black text-zinc-200 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          {opt.hint ? (
                            <div
                              className={`mt-0.5 truncate text-[10px] ${
                                active ? 'text-black/70' : 'text-zinc-500'
                              }`}
                            >
                              {opt.hint}
                            </div>
                          ) : null}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">الجودة (Bitrate)</span>
              <select
                value={String(audioOptions.bitrateKbps)}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    bitrateKbps: Number(e.target.value) as 64 | 96 | 128 | 192 | 256 | 320,
                  })
                }
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
              >
                <option value="64">64 kbps (صوت كلامي)</option>
                <option value="96">96 kbps</option>
                <option value="128">128 kbps (قياسي)</option>
                <option value="192">192 kbps (عالي)</option>
                <option value="256">256 kbps</option>
                <option value="320">320 kbps (أقصى جودة)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">معدل العيّنة (Sample Rate)</span>
              <select
                value={String(audioOptions.sampleRate)}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeAudioOptions({
                    ...audioOptions,
                    sampleRate:
                      val === 'original'
                        ? 'original'
                        : (Number(val) as 8000 | 16000 | 22050 | 44100 | 48000 | 96000),
                  });
                }}
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
              >
                <option value="original">الأصلي</option>
                <option value="8000">8000 Hz</option>
                <option value="16000">16000 Hz</option>
                <option value="22050">22050 Hz</option>
                <option value="44100">44100 Hz (CD)</option>
                <option value="48000">48000 Hz (Studio / Opus)</option>
                <option value="96000">96000 Hz (Hi-Res)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">القنوات (Channels)</span>
              <select
                value={audioOptions.channels}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    channels: e.target.value as 'original' | 'stereo' | 'mono',
                  })
                }
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
              >
                <option value="original">الأصلي</option>
                <option value="stereo">ستيريو (2.0)</option>
                <option value="mono">أحادي (Mono)</option>
              </select>
            </label>
          </div>

          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>إعدادات الصوت المتقدمة (السرعة، تضخيم dB، تلاشي، -14 LUFS، قص)</span>
              {advancedOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {advancedOpen ? (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-black/50 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">السرعة ({audioOptions.speed}x)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={audioOptions.speed}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, speed: Number(e.target.value) })
                    }
                    className="w-full accent-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">
                    مستوى الصوت ({audioOptions.volumeDb > 0 ? `+${audioOptions.volumeDb}` : audioOptions.volumeDb} dB)
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={audioOptions.volumeDb}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, volumeDb: Number(e.target.value) })
                    }
                    className="w-full accent-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">تلاشي دخول (ثانية)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={audioOptions.fadeInSec}
                    onChange={(e) =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        fadeInSec: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">تلاشي خروج (ثانية)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={audioOptions.fadeOutSec}
                    onChange={(e) =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        fadeOutSec: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">بداية القص (ثانية أو MM:SS)</span>
                  <input
                    type="text"
                    placeholder="00:00"
                    value={audioOptions.trimStartSec}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, trimStartSec: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">نهاية القص</span>
                  <input
                    type="text"
                    placeholder="النهاية"
                    value={audioOptions.trimEndSec}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, trimEndSec: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-1.5 font-mono text-xs text-white"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        normalizeLoudness: !audioOptions.normalizeLoudness,
                      })
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs transition ${
                      audioOptions.normalizeLoudness
                        ? 'border-white bg-white text-black font-semibold'
                        : 'border-white/15 bg-black text-zinc-300 hover:border-white/35'
                    }`}
                  >
                    تطبيع الصوت (-14 LUFS)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        stripMetadata: !audioOptions.stripMetadata,
                      })
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs transition ${
                      audioOptions.stripMetadata
                        ? 'border-white bg-white text-black font-semibold'
                        : 'border-white/15 bg-black text-zinc-300 hover:border-white/35'
                    }`}
                  >
                    مسح الميتاداتا
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ==================== IMAGE OPTIONS ==================== */}
      {activeCategory === 'image' ? (
        <div className="space-y-4">
          <div className="space-y-3">
            {imageGroups.map((groupName) => (
              <div key={groupName}>
                <div className="mb-1.5 text-[11px] font-medium text-zinc-400">{groupName}</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 md:grid-cols-6">
                  {IMAGE_TARGET_OPTIONS.filter((o) => (o.group || 'أخرى') === groupName).map(
                    (opt) => {
                      const active = imageOptions.target === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeImageOptions({ ...imageOptions, target: opt.id })}
                          className={`rounded-xl border px-2.5 py-2 text-right transition ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/10 bg-black text-zinc-200 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          {opt.hint ? (
                            <div
                              className={`mt-0.5 truncate text-[10px] ${
                                active ? 'text-black/70' : 'text-zinc-500'
                              }`}
                            >
                              {opt.hint}
                            </div>
                          ) : null}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">
                الجودة ({imageOptions.qualityPercent}%)
              </span>
              <input
                type="range"
                min={10}
                max={100}
                value={imageOptions.qualityPercent}
                onChange={(e) =>
                  onChangeImageOptions({ ...imageOptions, qualityPercent: Number(e.target.value) })
                }
                className="w-full accent-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">نسبة القص (Crop)</span>
              <select
                value={imageOptions.cropAspect}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    cropAspect: e.target.value as ImageCropAspect,
                  })
                }
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
              >
                <option value="none">بدون قص</option>
                <option value="1:1">مربع 1:1</option>
                <option value="16:9">عريض 16:9</option>
                <option value="9:16">عمودي 9:16 (Reels/TikTok)</option>
                <option value="4:3">كلاسيكي 4:3</option>
                <option value="4:5">إنستغرام 4:5</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">وضع تغيير الحجم</span>
              <select
                value={imageOptions.resizeMode}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    resizeMode: e.target.value as ImageResizeMode,
                  })
                }
                className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
              >
                <option value="fit">احتواء متناسب (Fit)</option>
                <option value="cover">تغطية وقص (Cover)</option>
                <option value="exact">أبعاد دقيقة (Exact)</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">أقصى عرض</span>
                <input
                  type="number"
                  placeholder="تلقائي"
                  value={imageOptions.maxWidth}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, maxWidth: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">أقصى ارتفاع</span>
                <input
                  type="number"
                  placeholder="تلقائي"
                  value={imageOptions.maxHeight}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, maxHeight: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() =>
                onChangeImageOptions({
                  ...imageOptions,
                  rotateDeg: (((imageOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3 py-1.5 text-xs text-zinc-200 hover:border-white/35"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>تدوير ({imageOptions.rotateDeg}°)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeImageOptions({ ...imageOptions, flipH: !imageOptions.flipH })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                imageOptions.flipH
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-black text-zinc-200'
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              <span>قلب أفقي</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeImageOptions({ ...imageOptions, flipV: !imageOptions.flipV })}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                imageOptions.flipV
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-black text-zinc-200'
              }`}
            >
              <FlipVertical2 className="h-3.5 w-3.5" />
              <span>قلب عمودي</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeImageOptions({ ...imageOptions, grayscale: !imageOptions.grayscale })
              }
              className={`rounded-xl border px-3 py-1.5 text-xs ${
                imageOptions.grayscale
                  ? 'border-white bg-white text-black font-semibold'
                  : 'border-white/15 bg-black text-zinc-200'
              }`}
            >
              أبيض وأسود
            </button>

            {imageOptions.target === 'ico' ? (
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-2.5 py-1 text-xs text-zinc-300">
                <span>حجم الأيقونة:</span>
                <select
                  value={String(imageOptions.icoSize)}
                  onChange={(e) =>
                    onChangeImageOptions({
                      ...imageOptions,
                      icoSize: Number(e.target.value) as ImageIcoSize,
                    })
                  }
                  className="bg-black text-white focus:outline-none"
                >
                  {[16, 32, 48, 64, 128, 256].map((sz) => (
                    <option key={sz} value={sz}>
                      حتى {sz}px
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {['jpg', 'bmp', 'tiff', 'gif', 'pdf'].includes(imageOptions.target) ? (
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-2.5 py-1 text-xs text-zinc-300">
                <span>خلفية الشفافية:</span>
                <input
                  type="color"
                  value={imageOptions.backgroundColor}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, backgroundColor: e.target.value })
                  }
                  className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>
            ) : null}

            {imageOptions.target === 'pdf' ? (
              <button
                type="button"
                onClick={() =>
                  onChangeImageOptions({
                    ...imageOptions,
                    mergeImagesIntoSinglePdf: !imageOptions.mergeImagesIntoSinglePdf,
                  })
                }
                className={`rounded-xl border px-3 py-1.5 text-xs ${
                  imageOptions.mergeImagesIntoSinglePdf
                    ? 'border-white bg-white text-black font-semibold'
                    : 'border-white/15 bg-black text-zinc-200'
                }`}
              >
                دمج جميع الصور في PDF واحد
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* ==================== SUBTITLE / DATA / DOC OPTIONS ==================== */}
      {activeCategory === 'subtitle_data' ? (
        <div className="space-y-4">
          {hasSubtitleFiles ? (
            <div>
              <div className="mb-1.5 text-[11px] font-medium text-zinc-400">صيغ الترجمة</div>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {SUBTITLE_FORMAT_IDS.map((fmt) => {
                  const active = subtitleDataOptions.target === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        onChangeSubtitleDataOptions({ ...subtitleDataOptions, target: fmt })
                      }
                      className={`rounded-xl border px-2.5 py-2 text-right transition ${
                        active
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-200 hover:border-white/25'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold uppercase">{fmt}</div>
                      <div
                        className={`mt-0.5 truncate text-[10px] ${
                          active ? 'text-black/70' : 'text-zinc-500'
                        }`}
                      >
                        {DATA_FORMAT_HINTS[fmt]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-zinc-400">
              البيانات المنظمة والمستندات
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-7">
              {DATA_FORMAT_IDS.map((fmt) => {
                const active = subtitleDataOptions.target === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() =>
                      onChangeSubtitleDataOptions({ ...subtitleDataOptions, target: fmt })
                    }
                    className={`rounded-xl border px-2.5 py-2 text-right transition ${
                      active
                        ? 'border-white bg-white text-black'
                        : 'border-white/10 bg-black text-zinc-200 hover:border-white/25'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold uppercase">{fmt}</div>
                    <div
                      className={`mt-0.5 truncate text-[10px] ${
                        active ? 'text-black/70' : 'text-zinc-500'
                      }`}
                    >
                      {DATA_FORMAT_HINTS[fmt]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {hasSubtitleFiles ? (
              <>
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">إزاحة التوقيت (مللي ثانية ±ms)</span>
                  <input
                    type="number"
                    step={100}
                    value={subtitleDataOptions.timeShiftMs}
                    onChange={(e) =>
                      onChangeSubtitleDataOptions({
                        ...subtitleDataOptions,
                        timeShiftMs: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 font-mono text-xs text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">مزامنة سرعة الإطارات (FPS Sync)</span>
                  <select
                    value={subtitleDataOptions.fpsConvert}
                    onChange={(e) =>
                      onChangeSubtitleDataOptions({
                        ...subtitleDataOptions,
                        fpsConvert: e.target.value as SubtitleFpsConvert,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-xs text-white"
                  >
                    <option value="none">بدون تغيير</option>
                    <option value="23.976_to_25">23.976 → 25 FPS (PAL)</option>
                    <option value="25_to_23.976">25 → 23.976 FPS (NTSC)</option>
                    <option value="23.976_to_24">23.976 → 24 FPS</option>
                    <option value="24_to_23.976">24 → 23.976 FPS</option>
                  </select>
                </label>
              </>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 pt-3">
              {hasSubtitleFiles ? (
                <button
                  type="button"
                  onClick={() =>
                    onChangeSubtitleDataOptions({
                      ...subtitleDataOptions,
                      stripTags: !subtitleDataOptions.stripTags,
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs ${
                    subtitleDataOptions.stripTags
                      ? 'border-white bg-white text-black font-semibold'
                      : 'border-white/15 bg-black text-zinc-200'
                  }`}
                >
                  تنظيف وسوم التنسيق (HTML/ASS)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onChangeSubtitleDataOptions({
                      ...subtitleDataOptions,
                      prettyPrint: !subtitleDataOptions.prettyPrint,
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs ${
                    subtitleDataOptions.prettyPrint
                      ? 'border-white bg-white text-black font-semibold'
                      : 'border-white/15 bg-black text-zinc-200'
                  }`}
                >
                  تنسيق مقروء (Pretty Print)
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onChangeSubtitleDataOptions({
                    ...subtitleDataOptions,
                    includeBom: !subtitleDataOptions.includeBom,
                  })
                }
                className={`rounded-xl border px-3 py-1.5 text-xs ${
                  subtitleDataOptions.includeBom
                    ? 'border-white bg-white text-black font-semibold'
                    : 'border-white/15 bg-black text-zinc-200'
                }`}
              >
                ترميز UTF-8 BOM (لتوافق Excel وWindows)
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
