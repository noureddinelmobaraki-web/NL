/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Category-aware Format Selector & Conversion Settings Panel for NL Converter.
 */

import {
  FileCode2,
  Film,
  Image as ImageIcon,
  Music,
  Play,
  RotateCw,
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
  type ImageConversionOptions,
  type SubtitleDataConversionOptions,
  type VideoConversionOptions,
} from '../converter.types';

export interface ConverterFormatControlsProps {
  activeCategory: ConverterCategory;
  categoryCounts: Record<ConverterCategory, number>;
  onSelectCategory: (cat: ConverterCategory) => void;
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

export function ConverterFormatControls({
  activeCategory,
  categoryCounts,
  onSelectCategory,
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
  const categories: Array<{ id: ConverterCategory; label: string; Icon: typeof Film }> = [
    { id: 'video', label: 'فيديو', Icon: Film },
    { id: 'audio', label: 'صوت', Icon: Music },
    { id: 'image', label: 'صور', Icon: ImageIcon },
    { id: 'subtitle_data', label: 'ترجمة وبيانات', Icon: FileCode2 },
  ];

  const availableCategories = categories.filter((c) => categoryCounts[c.id] > 0);
  const visibleTabs = availableCategories.length > 0 ? availableCategories : categories;

  return (
    <section className="rounded-2xl border border-white/10 bg-[#09090b] p-4 sm:p-5">
      {/* Category Switcher + Primary Convert CTA */}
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

        <button
          type="button"
          disabled={isConverting || categoryCounts[activeCategory] === 0}
          onClick={onStartBatchConvert}
          className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/40"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          <span>تحويل الملفات الآن</span>
        </button>
      </div>

      {/* Category Options */}
      {activeCategory === 'video' ? (
        <div className="mt-4 space-y-4">
          {(['فيديو', 'صوت من الفيديو', 'إطارات'] as const).map((group) => (
            <div key={group}>
              <p className="mb-2 text-[11px] font-medium text-zinc-400">{group}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
                {VIDEO_TARGET_OPTIONS.filter((opt) => opt.group === group).map((opt) => {
                  const selected = videoOptions.target === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeVideoOptions({ ...videoOptions, target: opt.id })}
                      className={`rounded-xl border px-3 py-2 text-right transition ${
                        selected
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-200 hover:border-white/30'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      {opt.hint ? (
                        <div
                          className={`mt-0.5 truncate text-[10px] ${
                            selected ? 'text-black/70' : 'text-zinc-500'
                          }`}
                        >
                          {opt.hint}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3 lg:grid-cols-6">
            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">الدقة</span>
              <select
                value={videoOptions.resolution}
                onChange={(e) =>
                  onChangeVideoOptions({
                    ...videoOptions,
                    resolution: e.target.value as VideoConversionOptions['resolution'],
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                <option value="original">الأصلية</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">الجودة / الضغط</span>
              <select
                value={videoOptions.quality}
                onChange={(e) =>
                  onChangeVideoOptions({
                    ...videoOptions,
                    quality: e.target.value as VideoConversionOptions['quality'],
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                <option value="high">عالية</option>
                <option value="balanced">متوازنة</option>
                <option value="compact">حجم صغير</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">معدل الإطارات (FPS)</span>
              <select
                value={String(videoOptions.fps)}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeVideoOptions({
                    ...videoOptions,
                    fps: val === 'original' ? 'original' : (Number(val) as 60 | 30 | 24 | 15),
                  });
                }}
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              >
                <option value="original">الأصلي</option>
                <option value="60">60</option>
                <option value="30">30</option>
                <option value="24">24</option>
                <option value="15">15</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">قص من (ثانية)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                placeholder="0"
                value={videoOptions.trimStartSec}
                onChange={(e) =>
                  onChangeVideoOptions({ ...videoOptions, trimStartSec: e.target.value })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">إلى (ثانية)</span>
              <input
                type="number"
                min={0}
                step="0.5"
                placeholder="نهاية الفيديو"
                value={videoOptions.trimEndSec}
                onChange={(e) =>
                  onChangeVideoOptions({ ...videoOptions, trimEndSec: e.target.value })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              />
            </label>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() =>
                  onChangeVideoOptions({ ...videoOptions, muteAudio: !videoOptions.muteAudio })
                }
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                  videoOptions.muteAudio
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-black text-zinc-300 hover:border-white/30'
                }`}
              >
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>كتم</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChangeVideoOptions({
                    ...videoOptions,
                    rotateDeg: (((videoOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-zinc-200 tabular-nums transition hover:border-white/35"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{videoOptions.rotateDeg}°</span>
              </button>
            </div>
          </div>

          {(videoOptions.target === 'frames_png' || videoOptions.target === 'frames_jpg') && (
            <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
              <span className="text-xs text-zinc-400">نمط استخراج الإطارات:</span>
              {(['1fps', 'keyframes'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeVideoOptions({ ...videoOptions, frameMode: mode })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    videoOptions.frameMode === mode
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-black text-zinc-300'
                  }`}
                >
                  {mode === '1fps' ? 'إطار كل ثانية (1fps)' : 'الإطارات الرئيسية (Keyframes)'}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeCategory === 'audio' ? (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
            {AUDIO_TARGET_OPTIONS.map((opt) => {
              const selected = audioOptions.target === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeAudioOptions({ ...audioOptions, target: opt.id })}
                  className={`rounded-xl border px-3 py-2 text-right transition ${
                    selected
                      ? 'border-white bg-white text-black'
                      : 'border-white/10 bg-black text-zinc-200 hover:border-white/30'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  {opt.hint ? (
                    <div
                      className={`mt-0.5 text-[10px] ${
                        selected ? 'text-black/70' : 'text-zinc-500'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3 lg:grid-cols-6">
            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">معدل البت (Bitrate)</span>
              <select
                value={audioOptions.bitrateKbps}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    bitrateKbps: Number(e.target.value) as AudioConversionOptions['bitrateKbps'],
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              >
                {[64, 128, 192, 256, 320].map((kbps) => (
                  <option key={kbps} value={kbps}>
                    {kbps} kbps
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">معدل العينة</span>
              <select
                value={audioOptions.sampleRate}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    sampleRate: Number(e.target.value) as AudioConversionOptions['sampleRate'],
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              >
                <option value={16000}>16 kHz</option>
                <option value={22050}>22.05 kHz</option>
                <option value={44100}>44.1 kHz</option>
                <option value={48000}>48 kHz</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">القنوات</span>
              <select
                value={audioOptions.channels}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    channels: e.target.value as 'stereo' | 'mono',
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                <option value="stereo">ستيريو (Stereo)</option>
                <option value="mono">أحادي (Mono)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">
                السرعة ({audioOptions.speed.toFixed(2)}x)
              </span>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={audioOptions.speed}
                onChange={(e) =>
                  onChangeAudioOptions({ ...audioOptions, speed: Number(e.target.value) })
                }
                className="mt-2 w-full accent-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">قص (من - إلى ثانية)</span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  placeholder="0"
                  value={audioOptions.trimStartSec}
                  onChange={(e) =>
                    onChangeAudioOptions({ ...audioOptions, trimStartSec: e.target.value })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-black px-2 py-2 font-mono text-xs text-white tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  placeholder="نهاية"
                  value={audioOptions.trimEndSec}
                  onChange={(e) =>
                    onChangeAudioOptions({ ...audioOptions, trimEndSec: e.target.value })
                  }
                  className="w-1/2 rounded-lg border border-white/15 bg-black px-2 py-2 font-mono text-xs text-white tabular-nums"
                />
              </div>
            </label>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    normalizeLoudness: !audioOptions.normalizeLoudness,
                  })
                }
                className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                  audioOptions.normalizeLoudness
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-black text-zinc-300 hover:border-white/30'
                }`}
              >
                موازنة الصوت (-14 LUFS)
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {activeCategory === 'image' ? (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
            {IMAGE_TARGET_OPTIONS.map((opt) => {
              const selected = imageOptions.target === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeImageOptions({ ...imageOptions, target: opt.id })}
                  className={`rounded-xl border px-3 py-2 text-right transition ${
                    selected
                      ? 'border-white bg-white text-black'
                      : 'border-white/10 bg-black text-zinc-200 hover:border-white/30'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  {opt.hint ? (
                    <div
                      className={`mt-0.5 text-[10px] ${
                        selected ? 'text-black/70' : 'text-zinc-500'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3 lg:grid-cols-6">
            <label className="block">
              <span className="mb-1 block font-mono text-[11px] text-zinc-400 tabular-nums">
                الجودة ({imageOptions.qualityPercent}%)
              </span>
              <input
                type="range"
                min={10}
                max={100}
                step={2}
                value={imageOptions.qualityPercent}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    qualityPercent: Number(e.target.value),
                  })
                }
                className="mt-2 w-full accent-white"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">أقصى عرض (px)</span>
              <input
                type="number"
                min={32}
                placeholder="تلقائي"
                value={imageOptions.maxWidth}
                onChange={(e) =>
                  onChangeImageOptions({ ...imageOptions, maxWidth: e.target.value })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">أقصى ارتفاع (px)</span>
              <input
                type="number"
                min={32}
                placeholder="تلقائي"
                value={imageOptions.maxHeight}
                onChange={(e) =>
                  onChangeImageOptions({ ...imageOptions, maxHeight: e.target.value })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] text-zinc-400">قص الأبعاد</span>
              <select
                value={imageOptions.cropAspect}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    cropAspect: e.target.value as ImageConversionOptions['cropAspect'],
                  })
                }
                className="w-full rounded-lg border border-white/15 bg-black px-2.5 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                <option value="none">بدون قص</option>
                <option value="1:1">1:1 مربع</option>
                <option value="16:9">16:9 عريض</option>
                <option value="9:16">9:16 طولي</option>
              </select>
            </label>

            <div className="flex items-end gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeImageOptions({
                    ...imageOptions,
                    rotateDeg: (((imageOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                  })
                }
                className="flex-1 rounded-lg border border-white/15 bg-black px-2 py-2 font-mono text-xs text-zinc-200 tabular-nums transition hover:border-white/35"
              >
                تدوير {imageOptions.rotateDeg}°
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeImageOptions({ ...imageOptions, flipH: !imageOptions.flipH })
                }
                className={`rounded-lg border px-2.5 py-2 text-xs transition ${
                  imageOptions.flipH
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-black text-zinc-300'
                }`}
              >
                عكس
              </button>
            </div>

            <div className="flex items-end gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeImageOptions({ ...imageOptions, grayscale: !imageOptions.grayscale })
                }
                className={`w-full rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                  imageOptions.grayscale
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-black text-zinc-300 hover:border-white/30'
                }`}
              >
                أبيض وأسود
              </button>
            </div>
          </div>

          {imageOptions.target === 'pdf' && categoryCounts.image > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/70 px-3.5 py-2.5">
              <span className="text-xs text-zinc-300">
                وضع تصدير PDF ({categoryCounts.image} صور):
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeImageOptions({ ...imageOptions, mergeImagesIntoSinglePdf: true })
                  }
                  className={`rounded-lg px-3 py-1 text-xs font-medium ${
                    imageOptions.mergeImagesIntoSinglePdf
                      ? 'bg-white text-black'
                      : 'border border-white/15 text-zinc-300'
                  }`}
                >
                  دمج في ملف PDF واحد
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeImageOptions({ ...imageOptions, mergeImagesIntoSinglePdf: false })
                  }
                  className={`rounded-lg px-3 py-1 text-xs font-medium ${
                    !imageOptions.mergeImagesIntoSinglePdf
                      ? 'bg-white text-black'
                      : 'border border-white/15 text-zinc-300'
                  }`}
                >
                  ملف PDF لكل صورة
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {activeCategory === 'subtitle_data' ? (
        <div className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-[11px] font-medium text-zinc-400">صيغ الترجمة الزمنية</p>
              <div className="flex flex-wrap gap-1.5">
                {SUBTITLE_FORMAT_IDS.map((fmt) => {
                  const selected = subtitleDataOptions.target === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        onChangeSubtitleDataOptions({ ...subtitleDataOptions, target: fmt })
                      }
                      className={`rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold uppercase transition ${
                        selected
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-200 hover:border-white/30'
                      }`}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-medium text-zinc-400">البيانات والمستندات</p>
              <div className="flex flex-wrap gap-1.5">
                {DATA_FORMAT_IDS.map((fmt) => {
                  const selected = subtitleDataOptions.target === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() =>
                        onChangeSubtitleDataOptions({ ...subtitleDataOptions, target: fmt })
                      }
                      className={`rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold uppercase transition ${
                        selected
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-black text-zinc-200 hover:border-white/30'
                      }`}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-white/10 pt-3">
            {hasSubtitleFiles || SUBTITLE_FORMAT_IDS.includes(subtitleDataOptions.target) ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-400">إزاحة التوقيت (±ms):</span>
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
                  className="w-28 rounded-lg border border-white/15 bg-black px-2.5 py-1.5 font-mono text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
                />
                {[-1000, -500, 500, 1000].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() =>
                      onChangeSubtitleDataOptions({
                        ...subtitleDataOptions,
                        timeShiftMs: subtitleDataOptions.timeShiftMs + delta,
                      })
                    }
                    className="rounded-lg border border-white/10 bg-black px-2.5 py-1 font-mono text-[11px] text-zinc-300 tabular-nums hover:border-white/30"
                  >
                    {delta > 0 ? `+${delta}` : delta}ms
                  </button>
                ))}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() =>
                onChangeSubtitleDataOptions({
                  ...subtitleDataOptions,
                  prettyPrint: !subtitleDataOptions.prettyPrint,
                })
              }
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                subtitleDataOptions.prettyPrint
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-black text-zinc-300'
              }`}
            >
              تنسيق مقروء (Pretty)
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
