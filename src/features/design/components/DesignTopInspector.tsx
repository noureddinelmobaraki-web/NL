/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Contextual Top Inspector Bar dynamically showing exact controls for
 * the selected Text / Shape / Image-Sticker / Icon / Canvas background.
 */

import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Copy,
  FlipHorizontal,
  FlipVertical,
  Italic,
  Loader2,
  Lock,
  Magnet,
  Scissors,
  Sparkles,
  Sticker,
  Trash2,
  Underline,
  Unlock,
  Wand2,
} from 'lucide-react';
import type {
  CanvasAlignTarget,
  DesignElement,
  DesignPage,
  DesignProject,
} from '../design.types';
import { DEFAULT_IMAGE_FILTERS } from '../design.types';
import {
  type DesignAiRewriteIntent,
  cutoutImageWithBgRe,
  editDesignImageWithAi,
  rewriteDesignText,
} from '../designAiClient';
import { DESIGN_FONTS } from '../designFonts';
import { useDesignStore } from '../useDesignStore';

const REWRITE_OPTIONS: { intent: DesignAiRewriteIntent; label: string }[] = [
  { intent: 'punchy_headline', label: 'عنوان جذاب ومؤثر' },
  { intent: 'shorter', label: 'اختصار ذكي' },
  { intent: 'professional', label: 'أسلوب احترافي تنفيذي' },
  { intent: 'arabic_diacritize', label: 'تشكيل عربي كامل' },
  { intent: 'translate_ar', label: 'ترجمة إلى العربية' },
  { intent: 'translate_en', label: 'ترجمة إلى الإنجليزية' },
  { intent: 'translate_fr', label: 'ترجمة إلى الفرنسية' },
];

export function DesignTopInspector({
  project,
  page,
  onOpenBackgroundTab,
}: {
  project: DesignProject;
  page: DesignPage;
  onOpenBackgroundTab: () => void;
}) {
  const {
    selectedIds,
    snapEnabled,
    setSnapEnabled,
    applyDesignOperations,
  } = useDesignStore();

  const selectedElements = page.elements.filter((e) => selectedIds.includes(e.id));
  const primary: DesignElement | null =
    selectedElements.length === 1 ? selectedElements[0] : null;

  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [textAiMenuPos, setTextAiMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [imageAiPopoverPos, setImageAiPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const [imageEditPrompt, setImageEditPrompt] = useState('');
  const textAiBtnRef = useRef<HTMLButtonElement | null>(null);
  const imageAiBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setTextAiMenuPos(null);
    setImageAiPopoverPos(null);
    setAiError(null);
  }, [primary?.id]);

  const updatePrimary = (patch: Partial<DesignElement>) => {
    if (!primary) return;
    applyDesignOperations([
      {
        op: 'updateElement',
        pageId: page.id,
        elementId: primary.id,
        patch,
      },
    ]);
  };

  const alignSelected = (align: CanvasAlignTarget) => {
    if (selectedIds.length === 0) return;
    applyDesignOperations([
      {
        op: 'alignElementsToCanvas',
        pageId: page.id,
        elementIds: selectedIds,
        align,
      },
    ]);
  };

  const handleRewriteText = async (intent: DesignAiRewriteIntent) => {
    if (!primary || primary.kind !== 'text' || aiBusy) return;
    setTextAiMenuPos(null);
    setAiError(null);
    setAiBusy('جاري تحسين النص...');
    try {
      const nextText = await rewriteDesignText({ text: primary.text, intent });
      updatePrimary({ text: nextText });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'تعذر تعديل النص.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleCutoutImage = async (enableStickerBorder: boolean) => {
    if (!primary || primary.kind !== 'image' || aiBusy) return;
    setAiError(null);
    setAiBusy(enableStickerBorder ? 'جاري التحويل لستيكر شفاف...' : 'جاري عزل الخلفية (BG RE)...');
    try {
      const cutoutSrc = await cutoutImageWithBgRe(primary.src);
      updatePrimary({
        src: cutoutSrc,
        fit: 'contain',
        ...(enableStickerBorder
          ? {
              stickerStroke: { enabled: true, width: 12, color: '#ffffff' },
              shadow: {
                enabled: true,
                color: 'rgba(0,0,0,0.45)',
                blur: 20,
                offsetX: 0,
                offsetY: 10,
              },
            }
          : {}),
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'تعذر عزل الخلفية.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleEditImageAi = async () => {
    if (!primary || primary.kind !== 'image' || aiBusy || !imageEditPrompt.trim()) return;
    setAiError(null);
    setAiBusy('جاري تعديل الصورة بالذكاء الاصطناعي...');
    try {
      const nextSrc = await editDesignImageWithAi({
        src: primary.src,
        editPrompt: imageEditPrompt.trim(),
        width: primary.width,
        height: primary.height,
      });
      updatePrimary({ src: nextSrc });
      setImageEditPrompt('');
      setImageAiPopoverPos(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'تعذر تعديل الصورة.');
    } finally {
      setAiBusy(null);
    }
  };

  return (
    <div className="h-11 bg-[#09090b] border-b border-white/10 px-3 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 text-xs text-zinc-200">
      {/* Snap toggle always reachable */}
      <button
        type="button"
        onClick={() => setSnapEnabled(!snapEnabled)}
        title="Toggle Magnetic Smart Alignment Guides"
        className={`h-7 px-2.5 rounded-md border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
          snapEnabled
            ? 'bg-white text-black border-white font-medium'
            : 'bg-black text-zinc-400 border-white/10 hover:text-white'
        }`}
      >
        <Magnet className="w-3.5 h-3.5" />
        <span>Snap</span>
      </button>

      <div className="h-5 w-px bg-white/10 shrink-0" />

      {/* No selection -> Page / Background controls */}
      {selectedElements.length === 0 && (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-zinc-400">
            Canvas {project.width} × {project.height} px
          </span>
          <span aria-hidden="true" className="text-zinc-600">
            ·
          </span>
          <button
            type="button"
            onClick={onOpenBackgroundTab}
            className="h-7 px-2.5 rounded-md bg-zinc-900 border border-white/10 hover:border-white/30 text-white flex items-center gap-2"
          >
            <span
              className="w-3.5 h-3.5 rounded-sm border border-white/25 inline-block"
              style={{
                background:
                  page.background.type === 'gradient'
                    ? page.background.gradient
                    : page.background.type === 'transparent'
                      ? 'repeating-conic-gradient(#3f3f46 0% 25%, #18181b 0% 50%) 50% / 8px 8px'
                      : page.background.color || '#ffffff',
              }}
            />
            <span>Background</span>
          </button>
          <span className="text-zinc-500 hidden md:inline">
            Click any element to edit, or double-click text directly on canvas
          </span>
        </div>
      )}

      {/* Multi-select actions */}
      {selectedElements.length > 1 && (
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="text-white font-medium mr-1">
            {selectedElements.length} selected
          </span>
          <button
            type="button"
            onClick={() => alignSelected('left')}
            className="h-7 px-2 rounded border border-white/10 hover:bg-white/10"
          >
            Left
          </button>
          <button
            type="button"
            onClick={() => alignSelected('centerX')}
            className="h-7 px-2 rounded border border-white/10 hover:bg-white/10"
          >
            Center X
          </button>
          <button
            type="button"
            onClick={() => alignSelected('centerY')}
            className="h-7 px-2 rounded border border-white/10 hover:bg-white/10"
          >
            Center Y
          </button>
          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'duplicateElements', pageId: page.id, elementIds: selectedIds },
              ])
            }
            className="h-7 px-2 rounded border border-white/10 hover:bg-white/10 flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'deleteElements', pageId: page.id, elementIds: selectedIds },
              ])
            }
            className="h-7 px-2 rounded border border-red-500/30 text-red-400 hover:bg-red-500/15 flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {/* Single element contextual inspector */}
      {primary && (
        <>
          {/* TEXT CONTROLS */}
          {primary.kind === 'text' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={primary.fontFamily}
                onChange={(e) => updatePrimary({ fontFamily: e.target.value })}
                aria-label="Font family"
                className="h-7 px-2 rounded-md bg-black border border-white/15 text-white text-xs max-w-[140px]"
              >
                {DESIGN_FONTS.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.label}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min={8}
                max={400}
                value={primary.fontSize}
                onChange={(e) =>
                  updatePrimary({ fontSize: Math.max(8, Number(e.target.value) || 16) })
                }
                aria-label="Font size"
                className="h-7 w-14 px-1.5 rounded-md bg-black border border-white/15 text-white text-center tabular-nums"
              />

              <label className="h-7 px-1.5 rounded-md bg-black border border-white/15 flex items-center gap-1 cursor-pointer">
                <input
                  type="color"
                  value={primary.color.startsWith('#') ? primary.color : '#ffffff'}
                  onChange={(e) => updatePrimary({ color: e.target.value })}
                  aria-label="Text color"
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={() =>
                  updatePrimary({ fontWeight: primary.fontWeight >= 700 ? 400 : 800 })
                }
                title="Bold"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.fontWeight >= 700
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <Bold className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => updatePrimary({ italic: !primary.italic })}
                title="Italic"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.italic
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => updatePrimary({ underline: !primary.underline })}
                title="Underline"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.underline
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-white/10 mx-0.5" />

              <button
                type="button"
                onClick={() => updatePrimary({ align: 'left' })}
                title="Align Left"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.align === 'left'
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updatePrimary({ align: 'center' })}
                title="Align Center"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.align === 'center'
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updatePrimary({ align: 'right' })}
                title="Align Right"
                className={`h-7 w-7 rounded flex items-center justify-center border ${
                  primary.align === 'right'
                    ? 'bg-white text-black border-white'
                    : 'bg-black text-zinc-400 border-white/10'
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  updatePrimary({
                    dir: primary.dir === 'rtl' ? 'ltr' : 'rtl',
                  })
                }
                title="Toggle RTL / LTR text direction"
                className="h-7 px-2 rounded border border-white/15 bg-black text-zinc-200 font-mono text-[11px] uppercase"
              >
                {primary.dir}
              </button>

              <label className="flex items-center gap-1 text-[11px] text-zinc-400 ml-1">
                <span>LH</span>
                <input
                  type="number"
                  step="0.05"
                  min={0.8}
                  max={2.6}
                  value={primary.lineHeight}
                  onChange={(e) =>
                    updatePrimary({ lineHeight: Number(e.target.value) || 1.25 })
                  }
                  className="h-7 w-12 px-1 rounded bg-black border border-white/15 text-white tabular-nums text-center"
                />
              </label>

              <button
                ref={textAiBtnRef}
                type="button"
                disabled={aiBusy !== null}
                onClick={() => {
                  if (textAiMenuPos) {
                    setTextAiMenuPos(null);
                    return;
                  }
                  const rect = textAiBtnRef.current?.getBoundingClientRect();
                  setTextAiMenuPos({
                    top: (rect?.bottom ?? 92) + 6,
                    left: Math.max(12, Math.min(window.innerWidth - 220, rect?.left ?? 200)),
                  });
                }}
                className="h-7 px-2.5 rounded-md bg-white text-black hover:bg-zinc-200 disabled:opacity-50 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ml-1"
              >
                {aiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span dir="rtl">تحسين النص</span>
              </button>
            </div>
          )}

          {/* SHAPE CONTROLS */}
          {primary.kind === 'shape' && (
            <div className="flex items-center gap-2 shrink-0">
              <label className="h-7 px-2 rounded-md bg-black border border-white/15 flex items-center gap-1.5 cursor-pointer">
                <span className="text-zinc-400">Fill</span>
                <input
                  type="color"
                  value={primary.fill.startsWith('#') ? primary.fill : '#ffffff'}
                  onChange={(e) => updatePrimary({ fill: e.target.value, gradient: undefined })}
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
              </label>

              <label className="h-7 px-2 rounded-md bg-black border border-white/15 flex items-center gap-1.5 cursor-pointer">
                <span className="text-zinc-400">Stroke</span>
                <input
                  type="color"
                  value={primary.strokeColor || '#ffffff'}
                  onChange={(e) =>
                    updatePrimary({
                      strokeColor: e.target.value,
                      strokeWidth: primary.strokeWidth || 4,
                    })
                  }
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={primary.strokeWidth ?? 0}
                  onChange={(e) =>
                    updatePrimary({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-10 bg-transparent text-white text-center tabular-nums outline-none"
                />
              </label>

              {(primary.shapeType === 'rect' || primary.shapeType === 'rounded_rect') && (
                <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                  <span>Radius</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={primary.borderRadius ?? 0}
                    onChange={(e) =>
                      updatePrimary({ borderRadius: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="h-7 w-12 px-1 rounded bg-black border border-white/15 text-white tabular-nums text-center"
                  />
                </label>
              )}

              <button
                type="button"
                onClick={() =>
                  updatePrimary({
                    shadow: primary.shadow?.enabled
                      ? { ...primary.shadow, enabled: false }
                      : {
                          enabled: true,
                          color: 'rgba(0,0,0,0.45)',
                          blur: 24,
                          offsetX: 0,
                          offsetY: 12,
                        },
                  })
                }
                className={`h-7 px-2.5 rounded border ${
                  primary.shadow?.enabled
                    ? 'bg-white text-black border-white font-medium'
                    : 'bg-black text-zinc-400 border-white/15'
                }`}
              >
                Shadow
              </button>
            </div>
          )}

          {/* IMAGE / STICKER CONTROLS */}
          {primary.kind === 'image' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  updatePrimary({ fit: primary.fit === 'cover' ? 'contain' : 'cover' })
                }
                className="h-7 px-2 rounded border border-white/15 bg-black text-zinc-200"
              >
                Fit: {primary.fit}
              </button>

              <button
                type="button"
                onClick={() => updatePrimary({ flipX: !primary.flipX })}
                title="Flip Horizontal"
                className={`h-7 w-7 rounded border flex items-center justify-center ${
                  primary.flipX ? 'bg-white text-black border-white' : 'bg-black text-zinc-300 border-white/15'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updatePrimary({ flipY: !primary.flipY })}
                title="Flip Vertical"
                className={`h-7 w-7 rounded border flex items-center justify-center ${
                  primary.flipY ? 'bg-white text-black border-white' : 'bg-black text-zinc-300 border-white/15'
                }`}
              >
                <FlipVertical className="w-3.5 h-3.5" />
              </button>

              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                <span>Radius</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={primary.borderRadius ?? 0}
                  onChange={(e) =>
                    updatePrimary({ borderRadius: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="h-7 w-12 px-1 rounded bg-black border border-white/15 text-white tabular-nums text-center"
                />
              </label>

              {/* AI Background Removal, Sticker Conversion & AI Reference Edit */}
              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleCutoutImage(false)}
                title="إزالة الخلفية (BG RE)"
                className="h-7 px-2.5 rounded border border-white/20 bg-black hover:border-white/50 text-white disabled:opacity-45 flex items-center gap-1 whitespace-nowrap"
              >
                {aiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Scissors className="w-3.5 h-3.5" />
                )}
                <span dir="rtl">إزالة الخلفية</span>
              </button>

              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={() => void handleCutoutImage(true)}
                title="عزل الخلفية وتحويل الصورة إلى ستيكر بحد أبيض"
                className="h-7 px-2.5 rounded border border-white/20 bg-black hover:border-white/50 text-white disabled:opacity-45 flex items-center gap-1 whitespace-nowrap"
              >
                <Sticker className="w-3.5 h-3.5" />
                <span dir="rtl">تحويل لستيكر</span>
              </button>

              <button
                ref={imageAiBtnRef}
                type="button"
                disabled={aiBusy !== null}
                onClick={() => {
                  if (imageAiPopoverPos) {
                    setImageAiPopoverPos(null);
                    return;
                  }
                  const rect = imageAiBtnRef.current?.getBoundingClientRect();
                  setImageAiPopoverPos({
                    top: (rect?.bottom ?? 92) + 6,
                    left: Math.max(12, Math.min(window.innerWidth - 320, rect?.left ?? 220)),
                  });
                }}
                className="h-7 px-2.5 rounded bg-white text-black hover:bg-zinc-200 disabled:opacity-45 font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span dir="rtl">تعديل بالذكاء الاصطناعي</span>
              </button>

              {/* Sticker Die-Cut Border Controls */}
              <button
                type="button"
                onClick={() =>
                  updatePrimary({
                    stickerStroke: primary.stickerStroke?.enabled
                      ? { ...primary.stickerStroke, enabled: false }
                      : { enabled: true, width: 12, color: '#ffffff' },
                  })
                }
                className={`h-7 px-2.5 rounded border flex items-center gap-1 ${
                  primary.stickerStroke?.enabled
                    ? 'bg-white text-black border-white font-medium'
                    : 'bg-black text-zinc-300 border-white/15 hover:text-white'
                }`}
              >
                <Sticker className="w-3.5 h-3.5" />
                <span>Outline</span>
              </button>

              {primary.stickerStroke?.enabled && (
                <div className="flex items-center gap-1 bg-black border border-white/15 rounded px-1.5 h-7">
                  <input
                    type="color"
                    value={primary.stickerStroke.color}
                    onChange={(e) =>
                      updatePrimary({
                        stickerStroke: {
                          ...primary.stickerStroke!,
                          color: e.target.value,
                        },
                      })
                    }
                    className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                  />
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={primary.stickerStroke.width}
                    onChange={(e) =>
                      updatePrimary({
                        stickerStroke: {
                          ...primary.stickerStroke!,
                          width: Math.max(1, Number(e.target.value) || 8),
                        },
                      })
                    }
                    className="w-9 bg-transparent text-white text-center tabular-nums outline-none"
                  />
                </div>
              )}

              <label className="flex items-center gap-1 text-[11px] text-zinc-400 ml-1">
                <span>Bright</span>
                <input
                  type="range"
                  min={40}
                  max={180}
                  value={(primary.filters ?? DEFAULT_IMAGE_FILTERS).brightness}
                  onChange={(e) =>
                    updatePrimary({
                      filters: {
                        ...(primary.filters ?? DEFAULT_IMAGE_FILTERS),
                        brightness: Number(e.target.value),
                      },
                    })
                  }
                  className="w-16 accent-white"
                />
              </label>

              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                <span>Gray</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={(primary.filters ?? DEFAULT_IMAGE_FILTERS).grayscale}
                  onChange={(e) =>
                    updatePrimary({
                      filters: {
                        ...(primary.filters ?? DEFAULT_IMAGE_FILTERS),
                        grayscale: Number(e.target.value),
                      },
                    })
                  }
                  className="w-14 accent-white"
                />
              </label>
            </div>
          )}

          {/* ICON CONTROLS */}
          {primary.kind === 'icon' && (
            <div className="flex items-center gap-2 shrink-0">
              <label className="h-7 px-2 rounded-md bg-black border border-white/15 flex items-center gap-1.5 cursor-pointer">
                <span className="text-zinc-400">Color</span>
                <input
                  type="color"
                  value={primary.color.startsWith('#') ? primary.color : '#ffffff'}
                  onChange={(e) => updatePrimary({ color: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                <span>Stroke</span>
                <input
                  type="number"
                  step="0.25"
                  min={0.75}
                  max={4}
                  value={primary.strokeWidth ?? 2}
                  onChange={(e) =>
                    updatePrimary({ strokeWidth: Number(e.target.value) || 2 })
                  }
                  className="h-7 w-12 px-1 rounded bg-black border border-white/15 text-white tabular-nums text-center"
                />
              </label>
            </div>
          )}

          {/* SHARED OPACITY, CANVAS ALIGN, ORDER, LOCK, DUPLICATE, DELETE */}
          <div className="h-5 w-px bg-white/10 mx-1 shrink-0" />

          <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 shrink-0">
            <span>Opacity</span>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round((primary.opacity ?? 1) * 100)}
              onChange={(e) => updatePrimary({ opacity: Number(e.target.value) / 100 })}
              className="w-16 accent-white"
            />
            <span className="tabular-nums w-8 text-zinc-300">
              {Math.round((primary.opacity ?? 1) * 100)}%
            </span>
          </label>

          <button
            type="button"
            onClick={() => alignSelected('centerX')}
            title="Center Horizontally on Canvas"
            className="h-7 w-7 rounded border border-white/10 hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('centerY')}
            title="Center Vertically on Canvas"
            className="h-7 w-7 rounded border border-white/10 hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'reorderElement', pageId: page.id, elementId: primary.id, direction: 'front' },
              ])
            }
            title="Bring to Front"
            className="h-7 w-7 rounded border border-white/10 hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'reorderElement', pageId: page.id, elementId: primary.id, direction: 'back' },
              ])
            }
            title="Send to Back"
            className="h-7 w-7 rounded border border-white/10 hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => updatePrimary({ locked: !primary.locked })}
            title={primary.locked ? 'Unlock' : 'Lock'}
            className={`h-7 w-7 rounded border flex items-center justify-center shrink-0 ${
              primary.locked
                ? 'bg-white text-black border-white'
                : 'border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            {primary.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'duplicateElements', pageId: page.id, elementIds: [primary.id] },
              ])
            }
            title="Duplicate (Ctrl+D)"
            className="h-7 w-7 rounded border border-white/10 text-zinc-300 hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              applyDesignOperations([
                { op: 'deleteElements', pageId: page.id, elementIds: [primary.id] },
              ])
            }
            title="Delete"
            className="h-7 w-7 rounded border border-red-500/30 text-red-400 hover:bg-red-500/15 flex items-center justify-center shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      {(aiBusy || aiError) && (
        <span
          dir="rtl"
          className={`px-2 py-1 rounded text-[11px] whitespace-nowrap shrink-0 ${
            aiError
              ? 'bg-red-500/15 text-red-300 border border-red-500/30'
              : 'bg-white/10 text-white'
          }`}
        >
          {aiBusy || aiError}
        </span>
      )}

      {/* Fixed Popover for AI Text Rewrite */}
      {textAiMenuPos && primary?.kind === 'text' && (
        <div
          dir="rtl"
          style={{ top: textAiMenuPos.top, left: textAiMenuPos.left }}
          className="fixed z-[9200] w-52 rounded-xl bg-[#09090b] border border-white/20 shadow-2xl p-1.5 space-y-1"
        >
          {REWRITE_OPTIONS.map((opt) => (
            <button
              key={opt.intent}
              type="button"
              onClick={() => void handleRewriteText(opt.intent)}
              className="w-full px-2.5 py-1.5 rounded-lg text-right text-xs text-zinc-200 hover:bg-white hover:text-black transition-colors"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Fixed Popover for AI Reference Image Edit */}
      {imageAiPopoverPos && primary?.kind === 'image' && (
        <div
          dir="rtl"
          style={{ top: imageAiPopoverPos.top, left: imageAiPopoverPos.left }}
          className="fixed z-[9200] w-72 rounded-xl bg-[#09090b] border border-white/20 shadow-2xl p-3 space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-white">
            <span>تعديل الصورة بالذكاء الاصطناعي</span>
            <button
              type="button"
              onClick={() => setImageAiPopoverPos(null)}
              className="text-zinc-400 hover:text-white text-[11px]"
            >
              إغلاق
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={imageEditPrompt}
            onChange={(e) => setImageEditPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleEditImageAi();
              }
            }}
            placeholder="مثال: أضف إضاءة ذهبية، أو غيّر الخلفية لاستوديو..."
            className="w-full h-8 px-2.5 rounded-lg bg-black border border-white/15 focus:border-white/45 text-xs text-white placeholder:text-zinc-600 outline-none"
          />
          <button
            type="button"
            disabled={!imageEditPrompt.trim() || aiBusy !== null}
            onClick={() => void handleEditImageAi()}
            className="w-full h-8 rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40 text-xs font-semibold"
          >
            تنفيذ التعديل
          </button>
        </div>
      )}
    </div>
  );
}
