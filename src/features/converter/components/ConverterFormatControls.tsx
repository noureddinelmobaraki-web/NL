/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified Full-Width Attached-Tile Format Selector & Advanced Settings Bar
 * for NL Universal Converter (`/converter`).
 */

import { useState } from 'react';
import {
  ArrowClockwise,
  CaretDown,
  CaretUp,
  Code,
  FilmStrip,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Play,
  SlidersHorizontal,
  SpeakerSlash,
  Waveform,
} from '@phosphor-icons/react';
import {
  AUDIO_TARGET_OPTIONS,
  DATA_FORMAT_IDS,
  IMAGE_TARGET_OPTIONS,
  SUBTITLE_FORMAT_IDS,
  VIDEO_TARGET_OPTIONS,
  type AudioConversionOptions,
  type AudioTargetFormat,
  type ConverterCategory,
  type ConverterProcessingMode,
  type ImageConversionOptions,
  type ImageCropAspect,
  type ImageIcoSize,
  type ImageResizeMode,
  type ImageTargetFormat,
  type SubtitleDataConversionOptions,
  type SubtitleDataTargetFormat,
  type SubtitleFpsConvert,
  type VideoConversionOptions,
  type VideoFpsPreset,
  type VideoQualityPreset,
  type VideoReencodeMode,
  type VideoResolutionPreset,
  type VideoTargetFormat,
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

const VIDEO_TILE_META: Record<VideoTargetFormat, { code: string; hint: string }> = {
  mp4: { code: 'MP4', hint: 'H.264' },
  mp4_whatsapp: { code: 'MP4 Lite', hint: 'Compact' },
  webm: { code: 'WEBM', hint: 'VP8' },
  webm_vp9: { code: 'WEBM', hint: 'VP9' },
  mov: { code: 'MOV', hint: 'QuickTime' },
  mkv: { code: 'MKV', hint: 'Matroska' },
  avi: { code: 'AVI', hint: 'MPEG-4' },
  flv: { code: 'FLV', hint: 'Flash' },
  mpeg: { code: 'MPEG', hint: 'MPEG-2' },
  '3gp': { code: '3GP', hint: 'Mobile' },
  ts: { code: 'TS', hint: 'Stream' },
  ogv: { code: 'OGV', hint: 'Theora' },
  gif: { code: 'GIF', hint: 'Animated' },
  webp_anim: { code: 'WEBP', hint: 'Animated' },
  mp3: { code: 'MP3', hint: 'Audio' },
  wav: { code: 'WAV', hint: 'PCM Audio' },
  m4a: { code: 'M4A', hint: 'AAC Audio' },
  aac: { code: 'AAC', hint: 'Raw Audio' },
  ogg: { code: 'OGG', hint: 'Vorbis' },
  opus: { code: 'OPUS', hint: '48 kHz' },
  flac: { code: 'FLAC', hint: 'Lossless' },
  aiff: { code: 'AIFF', hint: 'PCM' },
  m4r: { code: 'M4R', hint: 'Ringtone' },
  frames_png: { code: 'PNG ZIP', hint: 'Frames' },
  frames_jpg: { code: 'JPG ZIP', hint: 'Frames' },
  frames_webp: { code: 'WEBP ZIP', hint: 'Frames' },
};

const AUDIO_TILE_META: Record<AudioTargetFormat, { code: string; hint: string }> = {
  mp3: { code: 'MP3', hint: 'Universal' },
  wav: { code: 'WAV', hint: '16-bit PCM' },
  wav_24: { code: 'WAV 24', hint: '24-bit PCM' },
  m4a: { code: 'M4A', hint: 'AAC' },
  aac: { code: 'AAC', hint: 'Raw ADTS' },
  ogg: { code: 'OGG', hint: 'Vorbis' },
  opus: { code: 'OPUS', hint: '48 kHz' },
  webm_audio: { code: 'WEBM', hint: 'Opus Audio' },
  flac: { code: 'FLAC', hint: 'Lossless' },
  aiff: { code: 'AIFF', hint: 'Apple PCM' },
  m4r: { code: 'M4R', hint: 'Ringtone' },
  ac3: { code: 'AC3', hint: 'Dolby' },
  wma: { code: 'WMA', hint: 'Windows' },
};

const IMAGE_TILE_META: Record<ImageTargetFormat, { code: string; hint: string }> = {
  webp: { code: 'WEBP', hint: 'Web' },
  png: { code: 'PNG', hint: 'Lossless' },
  jpg: { code: 'JPG', hint: 'Photo' },
  avif: { code: 'AVIF', hint: 'Next-Gen' },
  gif: { code: 'GIF', hint: '256 Color' },
  bmp: { code: 'BMP', hint: 'Bitmap' },
  tiff: { code: 'TIFF', hint: 'Print' },
  ico: { code: 'ICO', hint: 'Icon' },
  svg: { code: 'SVG', hint: 'Vector' },
  pdf: { code: 'PDF', hint: 'Document' },
  mp4: { code: 'MP4', hint: 'Video' },
  webm: { code: 'WEBM', hint: 'Video' },
  mov: { code: 'MOV', hint: 'Video' },
};

const DATA_FORMAT_HINTS: Record<SubtitleDataTargetFormat, string> = {
  srt: 'SubRip',
  vtt: 'WebVTT',
  ass: 'SubStation',
  lrc: 'Synced',
  sbv: 'YouTube',
  txt: 'Plain Text',
  json: 'Structured',
  jsonl: 'Lines',
  csv: 'Table',
  tsv: 'Tab Table',
  yaml: 'Config',
  xml: 'Markup',
  toml: 'Config',
  ini: 'Settings',
  md: 'Markdown',
  html: 'Web Table',
  rtf: 'Rich Text',
  pdf: 'Document',
};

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
  const [advancedOpen, setAdvancedOpen] = useState(true);

  const categories: Array<{ id: ConverterCategory; label: string; Icon: typeof FilmStrip }> = [
    { id: 'video', label: 'Video', Icon: FilmStrip },
    { id: 'audio', label: 'Audio', Icon: Waveform },
    { id: 'image', label: 'Image', Icon: ImageIcon },
    { id: 'subtitle_data', label: 'Data & Subs', Icon: Code },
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

  const dataFormats = hasSubtitleFiles
    ? Array.from(new Set<SubtitleDataTargetFormat>([...SUBTITLE_FORMAT_IDS, ...DATA_FORMAT_IDS]))
    : DATA_FORMAT_IDS;

  return (
    <section className="w-full space-y-5 bg-white">
      {/* Category Switcher + Primary Convert CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {visibleTabs.map(({ id, label, Icon }) => {
            const active = activeCategory === id;
            const count = categoryCounts[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCategory(id)}
                className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#111111] text-white'
                    : 'border border-[#E5E7EB] bg-white text-[#52525B] hover:bg-[#F5F5F4] hover:text-[#111111]'
                }`}
              >
                <Icon size={15} weight="duotone" aria-hidden="true" />
                <span>{label}</span>
                {count > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-white/75' : 'text-[#6B7280]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-nl-action="converter.start"
          disabled={isConverting || categoryCounts[activeCategory] === 0}
          onClick={onStartBatchConvert}
          className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-md bg-[#111111] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
        >
          <Play size={14} weight="fill" aria-hidden="true" />
          <span>{isConverting ? 'Converting...' : 'Convert'}</span>
        </button>
      </div>

      {/* ==================== VIDEO FORMATS & PARAMETERS ==================== */}
      {activeCategory === 'video' && (
        <div className="space-y-4">
          <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-9">
            {VIDEO_TARGET_OPTIONS.map((opt) => {
              const active = videoOptions.target === opt.id;
              const meta = VIDEO_TILE_META[opt.id] ?? { code: opt.id.toUpperCase(), hint: 'Video' };
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeVideoOptions({ ...videoOptions, target: opt.id })}
                  className={`nlc-tile !gap-1 !p-3 ${active ? 'is-selected' : ''}`}
                >
                  <span className="font-mono text-xs font-semibold">{meta.code}</span>
                  <span className="nlc-tile-sub">{meta.hint}</span>
                </button>
              );
            })}
          </div>

          {!isVideoFramesTarget && !isVideoAudioExtract && (
            <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block space-y-1">
                <span className="cf-mono-label">Mode</span>
                <select
                  value={videoOptions.reencodeMode}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      reencodeMode: e.target.value as VideoReencodeMode,
                    })
                  }
                  className="cf-select"
                >
                  <option value="auto">Auto</option>
                  <option value="force_reencode">Re-encode</option>
                  <option value="fast_remux">Fast Remux</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="cf-mono-label">Resolution</span>
                <select
                  value={videoOptions.resolution}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      resolution: e.target.value as VideoResolutionPreset,
                    })
                  }
                  className="cf-select"
                >
                  <option value="original">Original</option>
                  <option value="2160p">4K (2160p)</option>
                  <option value="1440p">2K (1440p)</option>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                  <option value="360p">360p</option>
                  <option value="custom">Custom</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="cf-mono-label">FPS</span>
                <select
                  value={String(videoOptions.fps)}
                  onChange={(e) => {
                    const v = e.target.value;
                    const parsed: VideoFpsPreset =
                      v === 'original' || v === 'custom' ? v : (Number(v) as VideoFpsPreset);
                    onChangeVideoOptions({ ...videoOptions, fps: parsed });
                  }}
                  className="cf-select"
                >
                  <option value="original">Original</option>
                  <option value="60">60 FPS</option>
                  <option value="50">50 FPS</option>
                  <option value="30">30 FPS</option>
                  <option value="25">25 FPS</option>
                  <option value="24">24 FPS</option>
                  <option value="15">15 FPS</option>
                  <option value="12">12 FPS</option>
                  <option value="10">10 FPS</option>
                  <option value="custom">Custom</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="cf-mono-label">Quality</span>
                <select
                  value={videoOptions.quality}
                  onChange={(e) =>
                    onChangeVideoOptions({
                      ...videoOptions,
                      quality: e.target.value as VideoQualityPreset,
                    })
                  }
                  className="cf-select"
                >
                  <option value="lossless_near">Near Lossless (CRF 17)</option>
                  <option value="high">High (CRF 20)</option>
                  <option value="balanced">Balanced (CRF 24)</option>
                  <option value="compact">Compact (CRF 29)</option>
                  <option value="tiny">Smallest (CRF 34)</option>
                </select>
              </label>
            </div>
          )}

          {(videoOptions.resolution === 'custom' || videoOptions.fps === 'custom') && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
              {videoOptions.resolution === 'custom' && (
                <>
                  <label className="flex items-center gap-2 text-xs text-[#52525B]">
                    <span>Width</span>
                    <input
                      type="number"
                      min={64}
                      max={7680}
                      placeholder="1280"
                      value={videoOptions.customWidth || ''}
                      onChange={(e) =>
                        onChangeVideoOptions({ ...videoOptions, customWidth: e.target.value })
                      }
                      className="cf-input !w-24 !py-1.5"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#52525B]">
                    <span>Height</span>
                    <input
                      type="number"
                      min={64}
                      max={4320}
                      placeholder="720"
                      value={videoOptions.customHeight || ''}
                      onChange={(e) =>
                        onChangeVideoOptions({ ...videoOptions, customHeight: e.target.value })
                      }
                      className="cf-input !w-24 !py-1.5"
                    />
                  </label>
                </>
              )}
              {videoOptions.fps === 'custom' && (
                <label className="flex items-center gap-2 text-xs text-[#52525B]">
                  <span>Custom FPS</span>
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
                    className="cf-input !w-24 !py-1.5"
                  />
                </label>
              )}
            </div>
          )}

          {isVideoFramesTarget && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-4">
              <span className="cf-mono-label mr-1">Capture</span>
              {(['1fps', 'custom', 'keyframes'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeVideoOptions({ ...videoOptions, frameMode: mode })}
                  className={`cf-keycap cf-keycap--sm ${
                    videoOptions.frameMode === mode ? 'is-active' : ''
                  }`}
                >
                  {mode === '1fps' ? '1 FPS' : mode === 'custom' ? 'Custom FPS' : 'Keyframes'}
                </button>
              ))}
              {videoOptions.frameMode === 'custom' && (
                <input
                  type="number"
                  min={0.1}
                  max={30}
                  step={0.5}
                  value={videoOptions.customFrameFps || '2'}
                  onChange={(e) =>
                    onChangeVideoOptions({ ...videoOptions, customFrameFps: e.target.value })
                  }
                  className="cf-input !w-20 !py-1.5"
                  placeholder="2"
                />
              )}
            </div>
          )}

          <div className="border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#111111]"
            >
              <SlidersHorizontal size={14} weight="bold" />
              <span>More parameters</span>
              {advancedOpen ? <CaretUp size={13} /> : <CaretDown size={13} />}
            </button>

            {advancedOpen && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 sm:grid-cols-2 lg:grid-cols-5">
                <label className="block space-y-1">
                  <span className="cf-mono-label">Trim Start</span>
                  <input
                    type="text"
                    placeholder="00:00:00"
                    value={videoOptions.trimStartSec}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, trimStartSec: e.target.value })
                    }
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Trim End</span>
                  <input
                    type="text"
                    placeholder="End"
                    value={videoOptions.trimEndSec}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, trimEndSec: e.target.value })
                    }
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Speed ({videoOptions.speed}x)</span>
                  <select
                    value={String(videoOptions.speed)}
                    onChange={(e) =>
                      onChangeVideoOptions({ ...videoOptions, speed: Number(e.target.value) })
                    }
                    className="cf-select"
                  >
                    <option value="0.25">0.25x</option>
                    <option value="0.5">0.5x</option>
                    <option value="0.75">0.75x</option>
                    <option value="1">1x</option>
                    <option value="1.25">1.25x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2">2x</option>
                    <option value="4">4x</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Audio Bitrate</span>
                  <select
                    value={String(videoOptions.audioBitrateKbps || 128)}
                    onChange={(e) =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        audioBitrateKbps: Number(e.target.value) as 64 | 96 | 128 | 192 | 256 | 320,
                      })
                    }
                    className="cf-select"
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
                  <span className="cf-mono-label">Video Bitrate (kbps)</span>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    placeholder="Auto"
                    value={videoOptions.customBitrateKbps || ''}
                    onChange={(e) =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        customBitrateKbps: e.target.value,
                      })
                    }
                    className="cf-input"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        rotateDeg: (((videoOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                      })
                    }
                    className="cf-keycap cf-keycap--sm"
                  >
                    <ArrowClockwise size={14} weight="bold" />
                    <span>Rotate {videoOptions.rotateDeg}°</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, flipH: !videoOptions.flipH })
                    }
                    className={`cf-keycap cf-keycap--sm ${videoOptions.flipH ? 'is-active' : ''}`}
                  >
                    <FlipHorizontal size={14} weight="bold" />
                    <span>Flip H</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, flipV: !videoOptions.flipV })
                    }
                    className={`cf-keycap cf-keycap--sm ${videoOptions.flipV ? 'is-active' : ''}`}
                  >
                    <FlipVertical size={14} weight="bold" />
                    <span>Flip V</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({ ...videoOptions, muteAudio: !videoOptions.muteAudio })
                    }
                    className={`cf-keycap cf-keycap--sm ${videoOptions.muteAudio ? 'is-active' : ''}`}
                  >
                    <SpeakerSlash size={14} weight="bold" />
                    <span>Mute</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeVideoOptions({
                        ...videoOptions,
                        stripMetadata: !videoOptions.stripMetadata,
                      })
                    }
                    className={`cf-keycap cf-keycap--sm ${
                      videoOptions.stripMetadata ? 'is-active' : ''
                    }`}
                  >
                    <span>Strip Metadata</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== AUDIO FORMATS & PARAMETERS ==================== */}
      {activeCategory === 'audio' && (
        <div className="space-y-4">
          <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7">
            {AUDIO_TARGET_OPTIONS.map((opt) => {
              const active = audioOptions.target === opt.id;
              const meta = AUDIO_TILE_META[opt.id] ?? { code: opt.id.toUpperCase(), hint: 'Audio' };
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeAudioOptions({ ...audioOptions, target: opt.id })}
                  className={`nlc-tile !gap-1 !p-3 ${active ? 'is-selected' : ''}`}
                >
                  <span className="font-mono text-xs font-semibold">{meta.code}</span>
                  <span className="nlc-tile-sub">{meta.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="cf-mono-label">Bitrate</span>
              <select
                value={String(audioOptions.bitrateKbps)}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    bitrateKbps: Number(e.target.value) as 64 | 96 | 128 | 192 | 256 | 320,
                  })
                }
                className="cf-select"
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
              <span className="cf-mono-label">Sample Rate</span>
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
                className="cf-select"
              >
                <option value="original">Original</option>
                <option value="8000">8000 Hz</option>
                <option value="16000">16000 Hz</option>
                <option value="22050">22050 Hz</option>
                <option value="44100">44100 Hz</option>
                <option value="48000">48000 Hz</option>
                <option value="96000">96000 Hz</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="cf-mono-label">Channels</span>
              <select
                value={audioOptions.channels}
                onChange={(e) =>
                  onChangeAudioOptions({
                    ...audioOptions,
                    channels: e.target.value as 'original' | 'stereo' | 'mono',
                  })
                }
                className="cf-select"
              >
                <option value="original">Original</option>
                <option value="stereo">Stereo</option>
                <option value="mono">Mono</option>
              </select>
            </label>
          </div>

          <div className="border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#111111]"
            >
              <SlidersHorizontal size={14} weight="bold" />
              <span>More parameters</span>
              {advancedOpen ? <CaretUp size={13} /> : <CaretDown size={13} />}
            </button>

            {advancedOpen && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1">
                  <span className="cf-mono-label">Speed ({audioOptions.speed}x)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.05}
                    value={audioOptions.speed}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, speed: Number(e.target.value) })
                    }
                    className="w-full accent-[#111111]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">
                    Gain ({audioOptions.volumeDb > 0 ? `+${audioOptions.volumeDb}` : audioOptions.volumeDb} dB)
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
                    className="w-full accent-[#111111]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Fade In (s)</span>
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
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Fade Out (s)</span>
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
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Trim Start</span>
                  <input
                    type="text"
                    placeholder="00:00"
                    value={audioOptions.trimStartSec}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, trimStartSec: e.target.value })
                    }
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">Trim End</span>
                  <input
                    type="text"
                    placeholder="End"
                    value={audioOptions.trimEndSec}
                    onChange={(e) =>
                      onChangeAudioOptions({ ...audioOptions, trimEndSec: e.target.value })
                    }
                    className="cf-input"
                  />
                </label>

                <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        normalizeLoudness: !audioOptions.normalizeLoudness,
                      })
                    }
                    className={`cf-keycap cf-keycap--sm ${
                      audioOptions.normalizeLoudness ? 'is-active' : ''
                    }`}
                  >
                    Normalize -14 LUFS
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAudioOptions({
                        ...audioOptions,
                        stripMetadata: !audioOptions.stripMetadata,
                      })
                    }
                    className={`cf-keycap cf-keycap--sm ${
                      audioOptions.stripMetadata ? 'is-active' : ''
                    }`}
                  >
                    Strip Metadata
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== IMAGE FORMATS & PARAMETERS ==================== */}
      {activeCategory === 'image' && (
        <div className="space-y-4">
          <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7">
            {IMAGE_TARGET_OPTIONS.map((opt) => {
              const active = imageOptions.target === opt.id;
              const meta = IMAGE_TILE_META[opt.id] ?? { code: opt.id.toUpperCase(), hint: 'Image' };
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeImageOptions({ ...imageOptions, target: opt.id })}
                  className={`nlc-tile !gap-1 !p-3 ${active ? 'is-selected' : ''}`}
                >
                  <span className="font-mono text-xs font-semibold">{meta.code}</span>
                  <span className="nlc-tile-sub">{meta.hint}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block space-y-1">
              <span className="cf-mono-label">Quality ({imageOptions.qualityPercent}%)</span>
              <input
                type="range"
                min={10}
                max={100}
                value={imageOptions.qualityPercent}
                onChange={(e) =>
                  onChangeImageOptions({ ...imageOptions, qualityPercent: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[#111111]"
              />
            </label>

            <label className="block space-y-1">
              <span className="cf-mono-label">Crop</span>
              <select
                value={imageOptions.cropAspect}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    cropAspect: e.target.value as ImageCropAspect,
                  })
                }
                className="cf-select"
              >
                <option value="none">None</option>
                <option value="1:1">1:1</option>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="4:3">4:3</option>
                <option value="4:5">4:5</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="cf-mono-label">Resize</span>
              <select
                value={imageOptions.resizeMode}
                onChange={(e) =>
                  onChangeImageOptions({
                    ...imageOptions,
                    resizeMode: e.target.value as ImageResizeMode,
                  })
                }
                className="cf-select"
              >
                <option value="fit">Fit</option>
                <option value="cover">Cover</option>
                <option value="exact">Exact</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="cf-mono-label">Max W</span>
                <input
                  type="number"
                  placeholder="Auto"
                  value={imageOptions.maxWidth}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, maxWidth: e.target.value })
                  }
                  className="cf-input"
                />
              </label>
              <label className="block space-y-1">
                <span className="cf-mono-label">Max H</span>
                <input
                  type="number"
                  placeholder="Auto"
                  value={imageOptions.maxHeight}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, maxHeight: e.target.value })
                  }
                  className="cf-input"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() =>
                onChangeImageOptions({
                  ...imageOptions,
                  rotateDeg: (((imageOptions.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270),
                })
              }
              className="cf-keycap cf-keycap--sm"
            >
              <ArrowClockwise size={14} weight="bold" />
              <span>Rotate {imageOptions.rotateDeg}°</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeImageOptions({ ...imageOptions, flipH: !imageOptions.flipH })}
              className={`cf-keycap cf-keycap--sm ${imageOptions.flipH ? 'is-active' : ''}`}
            >
              <FlipHorizontal size={14} weight="bold" />
              <span>Flip H</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeImageOptions({ ...imageOptions, flipV: !imageOptions.flipV })}
              className={`cf-keycap cf-keycap--sm ${imageOptions.flipV ? 'is-active' : ''}`}
            >
              <FlipVertical size={14} weight="bold" />
              <span>Flip V</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeImageOptions({ ...imageOptions, grayscale: !imageOptions.grayscale })
              }
              className={`cf-keycap cf-keycap--sm ${imageOptions.grayscale ? 'is-active' : ''}`}
            >
              Grayscale
            </button>

            {imageOptions.target === 'ico' && (
              <label className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs text-[#52525B]">
                <span>Size</span>
                <select
                  value={String(imageOptions.icoSize)}
                  onChange={(e) =>
                    onChangeImageOptions({
                      ...imageOptions,
                      icoSize: Number(e.target.value) as ImageIcoSize,
                    })
                  }
                  className="bg-white font-mono text-base sm:text-xs text-[#111111] focus:outline-none"
                >
                  {[16, 32, 48, 64, 128, 256].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}px
                    </option>
                  ))}
                </select>
              </label>
            )}

            {['jpg', 'bmp', 'tiff', 'gif', 'pdf'].includes(imageOptions.target) && (
              <label className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-3 text-xs text-[#52525B]">
                <span>Background</span>
                <input
                  type="color"
                  value={imageOptions.backgroundColor}
                  onChange={(e) =>
                    onChangeImageOptions({ ...imageOptions, backgroundColor: e.target.value })
                  }
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent"
                />
              </label>
            )}

            {imageOptions.target === 'pdf' && (
              <button
                type="button"
                onClick={() =>
                  onChangeImageOptions({
                    ...imageOptions,
                    mergeImagesIntoSinglePdf: !imageOptions.mergeImagesIntoSinglePdf,
                  })
                }
                className={`cf-keycap cf-keycap--sm ${
                  imageOptions.mergeImagesIntoSinglePdf ? 'is-active' : ''
                }`}
              >
                Single PDF
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUBTITLE / DATA FORMATS & PARAMETERS ==================== */}
      {activeCategory === 'subtitle_data' && (
        <div className="space-y-4">
          <div className="nlc-tile-grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8">
            {dataFormats.map((fmt) => {
              const active = subtitleDataOptions.target === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    onChangeSubtitleDataOptions({ ...subtitleDataOptions, target: fmt })
                  }
                  className={`nlc-tile !gap-1 !p-3 ${active ? 'is-selected' : ''}`}
                >
                  <span className="font-mono text-xs font-semibold uppercase">{fmt}</span>
                  <span className="nlc-tile-sub">{DATA_FORMAT_HINTS[fmt]}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {hasSubtitleFiles && (
              <>
                <label className="block space-y-1">
                  <span className="cf-mono-label">Time Shift (ms)</span>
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
                    className="cf-input"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="cf-mono-label">FPS Sync</span>
                  <select
                    value={subtitleDataOptions.fpsConvert}
                    onChange={(e) =>
                      onChangeSubtitleDataOptions({
                        ...subtitleDataOptions,
                        fpsConvert: e.target.value as SubtitleFpsConvert,
                      })
                    }
                    className="cf-select"
                  >
                    <option value="none">None</option>
                    <option value="23.976_to_25">23.976 → 25 FPS</option>
                    <option value="25_to_23.976">25 → 23.976 FPS</option>
                    <option value="23.976_to_24">23.976 → 24 FPS</option>
                    <option value="24_to_23.976">24 → 23.976 FPS</option>
                  </select>
                </label>
              </>
            )}

            <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
              {hasSubtitleFiles ? (
                <button
                  type="button"
                  onClick={() =>
                    onChangeSubtitleDataOptions({
                      ...subtitleDataOptions,
                      stripTags: !subtitleDataOptions.stripTags,
                    })
                  }
                  className={`cf-keycap cf-keycap--sm ${
                    subtitleDataOptions.stripTags ? 'is-active' : ''
                  }`}
                >
                  Strip Tags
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
                  className={`cf-keycap cf-keycap--sm ${
                    subtitleDataOptions.prettyPrint ? 'is-active' : ''
                  }`}
                >
                  Pretty Print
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
                className={`cf-keycap cf-keycap--sm ${
                  subtitleDataOptions.includeBom ? 'is-active' : ''
                }`}
              >
                UTF-8 BOM
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
