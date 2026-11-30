/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Context-Sensitive Noir Right Inspector Panel for NL Vid Edit.
 */

import { useState } from 'react';
import {
  Layers,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { NormalizedBox } from '../objectTracker2d';
import {
  FILTER_PRESETS,
  KEYFRAME_PRESETS,
  TRANSITION_PRESETS,
  type AnyClip,
  type CaptionFontFamily,
  type EasingType,
  type MediaAssetItem,
  type MediaClip,
  type OverlayCaptionClip,
  type TransitionType,
  type VidEditOperation,
  type VidProjectState,
} from '../vidEdit.types';
import {
  AnimationAiCreatorBox,
  CaptionStyleAiCreatorBox,
  FilterAiCreatorBox,
  TransitionAiCreatorBox,
} from './InspectorFxAiBox';
import { InspectorSmartToolsTab } from './InspectorSmartToolsTab';

export interface InspectorPanelProps {
  project: VidProjectState;
  selectedClip: AnyClip | null;
  playheadSec: number;
  isRoiMode: boolean;
  pendingRoi: NormalizedBox | null;
  onToggleRoiMode: () => void;
  onClearRoi: () => void;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
}

type InspectorTab = 'transform' | 'fx' | 'motion' | 'tools';

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px] text-white/75">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-white/90">
          {value.toFixed(step < 0.1 ? 2 : 1)}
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
    </div>
  );
}

export function InspectorPanel({
  project,
  selectedClip,
  playheadSec,
  isRoiMode,
  pendingRoi,
  onToggleRoiMode,
  onClearRoi,
  onApplyOps,
  onAddAssets,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('transform');

  const isMedia =
    selectedClip !== null &&
    'kind' in selectedClip &&
    (selectedClip.kind === 'video' || selectedClip.kind === 'image' || selectedClip.kind === 'cutout');
  const mediaClip = isMedia ? (selectedClip as MediaClip) : null;

  const isOverlay =
    selectedClip !== null &&
    'kind' in selectedClip &&
    (selectedClip.kind === 'text' ||
      selectedClip.kind === 'caption' ||
      selectedClip.kind === 'badge' ||
      selectedClip.kind === 'arrow');
  const overlayClip = isOverlay ? (selectedClip as OverlayCaptionClip) : null;

  const visualClip = mediaClip ?? overlayClip;

  return (
    <aside className="w-72 lg:w-80 shrink-0 border-l border-white/10 bg-[#09090b] flex flex-col min-h-0">
      {/* Tab Strip */}
      <div className="shrink-0 grid grid-cols-4 border-b border-white/10 bg-[#0d0d10]">
        {(
          [
            { id: 'transform', label: 'تحويل', Icon: Sliders },
            { id: 'fx', label: 'فلاتر', Icon: Sparkles },
            { id: 'motion', label: 'حركة', Icon: Layers },
            { id: 'tools', label: 'أدوات', Icon: Wand2 },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] border-b-2 transition-colors ${
              activeTab === id
                ? 'border-white text-white bg-white/[0.04] font-semibold'
                : 'border-transparent text-white/50 hover:text-white/85'
            }`}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
        {activeTab === 'tools' ? (
          <InspectorSmartToolsTab
            project={project}
            selectedClip={selectedClip}
            playheadSec={playheadSec}
            isRoiMode={isRoiMode}
            pendingRoi={pendingRoi}
            onToggleRoiMode={onToggleRoiMode}
            onClearRoi={onClearRoi}
            onApplyOps={onApplyOps}
            onAddAssets={onAddAssets}
          />
        ) : !selectedClip ? (
          <div className="rounded-lg bg-[#111113] border border-white/10 p-4 text-center space-y-2">
            <p className="text-xs text-white/80 font-medium">اختر مقطعاً من التايملاين</p>
            <p className="text-[11px] text-white/45">
              أو افتح تبويب «أدوات» لتشغيل التتبّع البصري وإزالة الصمت والترجمة التلقائية
            </p>
          </div>
        ) : activeTab === 'transform' ? (
          <div className="space-y-3.5 text-xs">
            {'speed' in selectedClip && (
              <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-3">
                <SliderRow
                  label="السرعة (Speed)"
                  value={selectedClip.speed}
                  min={0.25}
                  max={3}
                  step={0.05}
                  suffix="x"
                  onChange={(val) => {
                    const nextDur = Math.max(
                      0.15,
                      Math.round(((selectedClip.outSec - selectedClip.inSec) / val) * 1000) / 1000,
                    );
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: selectedClip.id,
                        patch: { speed: val, durationSec: nextDur },
                      },
                    ]);
                  }}
                />
                <SliderRow
                  label="مستوى الصوت"
                  value={selectedClip.volume}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(val) =>
                    onApplyOps([
                      { type: 'updateClip', clipId: selectedClip.id, patch: { volume: val } },
                    ])
                  }
                />
              </div>
            )}

            {visualClip && (
              <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-3">
                <SliderRow
                  label="الموضع الأفقي X"
                  value={visualClip.transform.x}
                  min={-0.8}
                  max={0.8}
                  step={0.02}
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, x: val } },
                      },
                    ])
                  }
                />
                <SliderRow
                  label="الموضع العمودي Y"
                  value={visualClip.transform.y}
                  min={-0.8}
                  max={0.8}
                  step={0.02}
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, y: val } },
                      },
                    ])
                  }
                />
                <SliderRow
                  label="التكبير (Scale)"
                  value={visualClip.transform.scale}
                  min={0.2}
                  max={2.8}
                  step={0.05}
                  suffix="x"
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, scale: val } },
                      },
                    ])
                  }
                />
                <SliderRow
                  label="الدوران"
                  value={visualClip.transform.rotation}
                  min={-180}
                  max={180}
                  step={1}
                  suffix="°"
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, rotation: val } },
                      },
                    ])
                  }
                />
                <SliderRow
                  label="الشفافية"
                  value={visualClip.transform.opacity}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, opacity: val } },
                      },
                    ])
                  }
                />
                <SliderRow
                  label="عمق 2.5D Parallax"
                  value={visualClip.transform.parallaxDepth}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: visualClip.id,
                        patch: { transform: { ...visualClip.transform, parallaxDepth: val } },
                      },
                    ])
                  }
                />

                {project.objectTracks.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <label className="text-[11px] text-white/75 block">ربط بحركة الجسم</label>
                    <select
                      value={visualClip.pinnedTrackId ?? ''}
                      onChange={(e) =>
                        onApplyOps([
                          {
                            type: 'pinClipToObjectTrack',
                            clipId: visualClip.id,
                            trackPathId: e.target.value || null,
                          },
                        ])
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs"
                    >
                      <option value="">غير مرتبط</option>
                      {project.objectTracks.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {overlayClip && (
              <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-white/75 block">النص</label>
                  <textarea
                    rows={2}
                    dir="auto"
                    value={overlayClip.text}
                    onChange={(e) =>
                      onApplyOps([
                        { type: 'updateClip', clipId: overlayClip.id, patch: { text: e.target.value } },
                      ])
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-white/75 block">الخط (Typography)</label>
                  <select
                    value={overlayClip.style.fontFamily}
                    onChange={(e) =>
                      onApplyOps([
                        {
                          type: 'updateClip',
                          clipId: overlayClip.id,
                          patch: {
                            style: {
                              ...overlayClip.style,
                              fontFamily: e.target.value as CaptionFontFamily,
                            },
                          },
                        },
                      ])
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs"
                  >
                    {(['Cairo', 'Readex Pro', 'Tajawal', 'Bebas Neue', 'Inter'] as const).map(
                      (font) => (
                        <option key={font} value={font}>
                          {font}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <SliderRow
                  label="حجم الخط"
                  value={overlayClip.style.fontSize}
                  min={22}
                  max={110}
                  step={2}
                  suffix="px"
                  onChange={(val) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: overlayClip.id,
                        patch: { style: { ...overlayClip.style, fontSize: val } },
                      },
                    ])
                  }
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] text-white/75">لون التمييز</label>
                  <input
                    type="color"
                    value={overlayClip.style.highlightColor}
                    onChange={(e) =>
                      onApplyOps([
                        {
                          type: 'updateClip',
                          clipId: overlayClip.id,
                          patch: {
                            style: { ...overlayClip.style, highlightColor: e.target.value },
                          },
                        },
                      ])
                    }
                    className="w-8 h-6 bg-transparent border border-white/15 rounded cursor-pointer"
                  />
                </div>
                <CaptionStyleAiCreatorBox
                  onApplyStyle={(style) =>
                    onApplyOps([
                      {
                        type: 'updateClip',
                        clipId: overlayClip.id,
                        patch: { style },
                      },
                    ])
                  }
                />
              </div>
            )}
          </div>
        ) : activeTab === 'fx' ? (
          mediaClip ? (
            <div className="space-y-3.5 text-xs">
              <FilterAiCreatorBox
                activePresetId={mediaClip.filter.presetId}
                onApplyFilter={(filter) =>
                  onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter }])
                }
              />
              <div className="grid grid-cols-2 gap-1.5">
                {FILTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onApplyOps([
                        {
                          type: 'setClipFilter',
                          clipId: mediaClip.id,
                          filter: { ...preset.recipe, presetId: preset.id },
                        },
                      ])
                    }
                    className={`px-2 py-2 rounded-lg text-[11px] border text-right transition-colors ${
                      mediaClip.filter.presetId === preset.id
                        ? 'bg-white text-black border-white font-semibold'
                        : 'bg-[#111113] text-white/80 border-white/10 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
                <SliderRow
                  label="السطوع"
                  value={mediaClip.filter.brightness}
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { brightness: v } }])
                  }
                />
                <SliderRow
                  label="التباين"
                  value={mediaClip.filter.contrast}
                  min={0.4}
                  max={2}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { contrast: v } }])
                  }
                />
                <SliderRow
                  label="التشبع"
                  value={mediaClip.filter.saturation}
                  min={0}
                  max={2}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { saturation: v } }])
                  }
                />
                <SliderRow
                  label="حرارة اللون"
                  value={mediaClip.filter.temperature}
                  min={-1}
                  max={1}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { temperature: v } }])
                  }
                />
                <SliderRow
                  label="التلاشي الجانبي (Vignette)"
                  value={mediaClip.filter.vignette}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { vignette: v } }])
                  }
                />
                <SliderRow
                  label="تحبب 35mm (Grain)"
                  value={mediaClip.filter.grain}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { grain: v } }])
                  }
                />
                <SliderRow
                  label="انزياح RGB"
                  value={mediaClip.filter.rgbSplit}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { rgbSplit: v } }])
                  }
                />
                <SliderRow
                  label="توهج سينمائي (Bloom)"
                  value={mediaClip.filter.bloom}
                  min={0}
                  max={1}
                  step={0.05}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { bloom: v } }])
                  }
                />
                <SliderRow
                  label="أشرطة سينمائية (Letterbox)"
                  value={mediaClip.filter.letterbox}
                  min={0}
                  max={0.22}
                  step={0.01}
                  onChange={(v) =>
                    onApplyOps([{ type: 'setClipFilter', clipId: mediaClip.id, filter: { letterbox: v } }])
                  }
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-white/55">اختر مقطع فيديو أو صورة لتطبيق الفلاتر اللونية.</p>
          )
        ) : visualClip ? (
          <div className="space-y-3.5 text-xs">
            {/* Transitions */}
            <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
              <div className="font-semibold text-white">الانتقالات (Transitions)</div>
              {(['in', 'out'] as const).map((edge) => {
                const tr = edge === 'in' ? visualClip.transitionIn : visualClip.transitionOut;
                return (
                  <div key={edge} className="space-y-1.5 pt-1 border-t border-white/10 first:border-t-0">
                    <div className="flex items-center justify-between text-[11px] text-white/70">
                      <span>{edge === 'in' ? 'انتقال الدخول' : 'انتقال الخروج'}</span>
                      <span className="font-mono tabular-nums">{tr.durationSec.toFixed(2)}s</span>
                    </div>
                    <select
                      value={tr.type}
                      onChange={(e) =>
                        onApplyOps([
                          {
                            type: 'setClipTransition',
                            clipId: visualClip.id,
                            edge,
                            transition: { ...tr, type: e.target.value as TransitionType },
                          },
                        ])
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-xs"
                    >
                      {TRANSITION_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
              <TransitionAiCreatorBox
                onApplyTransition={(edge, transition) =>
                  onApplyOps([
                    {
                      type: 'setClipTransition',
                      clipId: visualClip.id,
                      edge,
                      transition,
                    },
                  ])
                }
              />
            </div>

            {/* Keyframes */}
            <div className="rounded-lg bg-[#111113] border border-white/10 p-3 space-y-2.5">
              <AnimationAiCreatorBox
                targetKind={mediaClip?.kind === 'cutout' ? 'cutout' : overlayClip ? 'overlay' : 'media'}
                onApplyKeyframes={(keyframes) =>
                  onApplyOps([{ type: 'setClipKeyframes', clipId: visualClip.id, keyframes }])
                }
              />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">المفاتيح الحركية (Keyframes)</span>
                <button
                  type="button"
                  onClick={() => {
                    const localT = Math.max(
                      0,
                      Math.min(visualClip.durationSec, playheadSec - visualClip.startSec),
                    );
                    const nextKfs = [
                      ...visualClip.keyframes,
                      {
                        tSec: Math.round(localT * 100) / 100,
                        x: visualClip.transform.x,
                        y: visualClip.transform.y,
                        scale: visualClip.transform.scale,
                        rotation: visualClip.transform.rotation,
                        opacity: visualClip.transform.opacity,
                        easing: 'easeInOut' as EasingType,
                      },
                    ];
                    onApplyOps([{ type: 'setClipKeyframes', clipId: visualClip.id, keyframes: nextKfs }]);
                  }}
                  className="px-2 py-1 rounded bg-white text-black text-[10px] font-semibold"
                >
                  + مفتاح الآن
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {KEYFRAME_PRESETS.map((kp) => (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() =>
                      onApplyOps([
                        {
                          type: 'setClipKeyframes',
                          clipId: visualClip.id,
                          keyframes: kp.build(visualClip.durationSec),
                        },
                      ])
                    }
                    className="px-2 py-1.5 rounded bg-black border border-white/10 text-white/80 hover:text-white text-[11px] text-right"
                  >
                    {kp.label}
                  </button>
                ))}
              </div>

              {visualClip.keyframes.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-white/10">
                  {visualClip.keyframes.map((kf, idx) => (
                    <div
                      key={`${kf.tSec}-${idx}`}
                      className="flex items-center justify-between gap-2 bg-black/60 border border-white/10 rounded px-2 py-1 text-[11px]"
                    >
                      <span className="font-mono tabular-nums text-white/80">
                        @{kf.tSec.toFixed(2)}s ({kf.easing || 'linear'})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onApplyOps([
                            {
                              type: 'setClipKeyframes',
                              clipId: visualClip.id,
                              keyframes: visualClip.keyframes.filter((_, i) => i !== idx),
                            },
                          ])
                        }
                        className="text-white/45 hover:text-red-300 text-[10px]"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-white/55">اختر مقطعاً بصرياً لتعديل الانتقالات والحركة.</p>
        )}
      </div>
    </aside>
  );
}
