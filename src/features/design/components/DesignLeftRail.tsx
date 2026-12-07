/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Canva-style Left Tool Rail + Expandable Drawer for NL Design Studio:
 * - Templates (Presentations, CVs, Social/YouTube/Albums, Stickers)
 * - Elements & Shapes (10 vector shapes + 64+ searchable vector SVG icons)
 * - Text (Heading, Subheading, Body + Arabic/Latin Font Pairings)
 * - Uploads (Drag-and-drop PNG/JPG/WebP/SVG stored in IndexedDB + Sticker insert)
 * - Background (Solid swatches, Gradients, Transparent checkerboard, Image + blur/opacity)
 * - Layers (Reorderable stack, inline rename, Lock/Unlock, Hide/Show, Delete)
 */

import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Lock,
  Palette,
  Search,
  Shapes,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_FILTERS,
  createDesignId,
  type DesignElement,
  type DesignIconElement,
  type DesignImageElement,
  type DesignPage,
  type DesignProject,
  type DesignShapeElement,
  type DesignShapeType,
  type DesignTextElement,
  type DesignUploadedAsset,
} from '../design.types';
import { DESIGN_FONT_PAIRINGS } from '../designFonts';
import { DESIGN_VECTOR_ICONS } from '../designIcons';
import {
  CURATED_GRADIENTS,
  CURATED_SOLID_SWATCHES,
  DESIGN_TEMPLATES,
} from '../designTemplates';
import { useDesignStore } from '../useDesignStore';
import { DesignAiStudioPanel } from './DesignAiStudioPanel';
import { DesignStockPanel } from './DesignStockPanel';

export type DesignRailTab =
  | 'ai'
  | 'templates'
  | 'stock'
  | 'elements'
  | 'text'
  | 'uploads'
  | 'background'
  | 'layers';

const SHAPE_CARDS: { type: DesignShapeType; label: string }[] = [
  { type: 'rect', label: 'Rectangle' },
  { type: 'rounded_rect', label: 'Rounded' },
  { type: 'circle', label: 'Circle' },
  { type: 'ellipse', label: 'Ellipse' },
  { type: 'triangle', label: 'Triangle' },
  { type: 'star', label: 'Star' },
  { type: 'arrow', label: 'Arrow' },
  { type: 'pill', label: 'Pill' },
  { type: 'badge', label: 'Badge' },
  { type: 'line', label: 'Divider' },
];

export function DesignLeftRail({
  activeTab,
  setActiveTab,
  drawerOpen,
  setDrawerOpen,
  project,
  page,
  uploads,
  onUploadFiles,
  onDeleteUpload,
  onFitToScreen,
}: {
  activeTab: DesignRailTab;
  setActiveTab: (tab: DesignRailTab) => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  project: DesignProject;
  page: DesignPage;
  uploads: DesignUploadedAsset[];
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onDeleteUpload: (id: string) => Promise<void>;
  onFitToScreen: (w: number, h: number) => void;
}) {
  const { selectedIds, setSelectedIds, applyDesignOperations, loadProjectFresh } =
    useDesignStore();

  const [tplCategory, setTplCategory] = useState<'all' | 'presentation' | 'cv' | 'social' | 'sticker'>('all');
  const [iconQuery, setIconQuery] = useState('');
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [layerNameDraft, setLayerNameDraft] = useState('');
  const [bgImageUrlInput, setBgImageUrlInput] = useState('');
  const [dragOverUploads, setDragOverUploads] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredTemplates = useMemo(
    () =>
      tplCategory === 'all'
        ? DESIGN_TEMPLATES
        : DESIGN_TEMPLATES.filter((t) => t.category === tplCategory),
    [tplCategory],
  );

  const filteredIcons = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return DESIGN_VECTOR_ICONS;
    return DESIGN_VECTOR_ICONS.filter(
      (i) => i.name.includes(q) || i.label.toLowerCase().includes(q) || i.category.includes(q),
    );
  }, [iconQuery]);

  const handleTabClick = (tab: DesignRailTab) => {
    if (activeTab === tab && drawerOpen) {
      setDrawerOpen(false);
    } else {
      setActiveTab(tab);
      setDrawerOpen(true);
    }
  };

  const addShape = (shapeType: DesignShapeType) => {
    const isLine = shapeType === 'line';
    const w = isLine ? Math.round(project.width * 0.45) : Math.round(Math.min(project.width, project.height) * 0.24);
    const h = isLine ? 6 : shapeType === 'pill' ? Math.round(w * 0.36) : w;
    const isDarkBg =
      page.background.type === 'solid' &&
      ['#09090b', '#18181b', '#0f172a', '#000000'].includes((page.background.color || '').toLowerCase());
    const fill = isDarkBg ? '#ffffff' : '#18181b';

    const el: DesignShapeElement = {
      id: createDesignId('shp'),
      name: shapeType.replace('_', ' '),
      kind: 'shape',
      shapeType,
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      fill,
      borderRadius: shapeType === 'rounded_rect' ? 24 : 0,
    };
    applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el }]);
  };

  const addIcon = (iconName: string, label: string) => {
    const size = Math.round(Math.min(project.width, project.height) * 0.14);
    const isDarkBg =
      page.background.type === 'solid' &&
      ['#09090b', '#18181b', '#0f172a', '#000000'].includes((page.background.color || '').toLowerCase());
    const el: DesignIconElement = {
      id: createDesignId('ico'),
      name: label,
      kind: 'icon',
      iconName,
      x: Math.round((project.width - size) / 2),
      y: Math.round((project.height - size) / 2),
      width: size,
      height: size,
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      color: isDarkBg ? '#ffffff' : '#09090b',
      strokeWidth: 2,
    };
    applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el }]);
  };

  const addTextPreset = (preset: 'heading' | 'subheading' | 'body' | 'arabic') => {
    const isDarkBg =
      page.background.type !== 'solid' ||
      ['#09090b', '#18181b', '#0f172a', '#000000'].includes((page.background.color || '').toLowerCase());
    const color = isDarkBg ? '#ffffff' : '#09090b';
    const w = Math.round(project.width * 0.6);
    const cfg =
      preset === 'heading'
        ? { text: 'Add a Heading', fontSize: 72, fontWeight: 800, dir: 'ltr' as const, align: 'center' as const }
        : preset === 'subheading'
          ? { text: 'Add a Subheading', fontSize: 42, fontWeight: 600, dir: 'ltr' as const, align: 'center' as const }
          : preset === 'arabic'
            ? { text: 'أضف عنواناً عربياً', fontSize: 64, fontWeight: 800, dir: 'rtl' as const, align: 'center' as const }
            : { text: 'Add body copy here to explain your visual idea.', fontSize: 28, fontWeight: 400, dir: 'auto' as const, align: 'center' as const };

    const el: DesignTextElement = {
      id: createDesignId('txt'),
      name: cfg.text.slice(0, 20),
      kind: 'text',
      x: Math.round((project.width - w) / 2),
      y: Math.round(project.height * 0.42),
      width: w,
      height: Math.round(cfg.fontSize * 1.8),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      text: cfg.text,
      fontFamily: '"Cairo", "Readex Pro", sans-serif',
      fontSize: cfg.fontSize,
      fontWeight: cfg.fontWeight,
      italic: false,
      underline: false,
      color,
      align: cfg.align,
      dir: cfg.dir,
      lineHeight: 1.25,
      letterSpacing: 0,
    };
    applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el }]);
  };

  const addFontPairing = (pairingId: string) => {
    const pair = DESIGN_FONT_PAIRINGS.find((p) => p.id === pairingId);
    if (!pair) return;
    const isDarkBg =
      page.background.type !== 'solid' ||
      ['#09090b', '#18181b', '#0f172a', '#000000'].includes((page.background.color || '').toLowerCase());
    const color = isDarkBg ? '#ffffff' : '#09090b';
    const subColor = isDarkBg ? '#d4d4d8' : '#52525b';
    const w = Math.round(project.width * 0.68);
    const x = Math.round((project.width - w) / 2);
    const y1 = Math.round(project.height * 0.36);

    const hEl: DesignTextElement = {
      id: createDesignId('txt'),
      name: pair.label,
      kind: 'text',
      x,
      y: y1,
      width: w,
      height: Math.round(pair.headingSize * 1.6),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      text: pair.headingText,
      fontFamily: pair.headingFont,
      fontSize: pair.headingSize,
      fontWeight: pair.headingWeight,
      italic: false,
      underline: false,
      color,
      align: pair.dir === 'rtl' ? 'right' : 'left',
      dir: pair.dir,
      lineHeight: 1.15,
      letterSpacing: 0,
    };
    const sEl: DesignTextElement = {
      id: createDesignId('txt'),
      name: `${pair.label} Sub`,
      kind: 'text',
      x,
      y: y1 + Math.round(pair.headingSize * 1.45),
      width: w,
      height: Math.round(pair.subSize * 2.5),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      text: pair.subText,
      fontFamily: pair.subFont,
      fontSize: pair.subSize,
      fontWeight: 500,
      italic: false,
      underline: false,
      color: subColor,
      align: pair.dir === 'rtl' ? 'right' : 'left',
      dir: pair.dir,
      lineHeight: 1.4,
      letterSpacing: 0,
    };
    applyDesignOperations([
      { op: 'addElement', pageId: page.id, element: hEl },
      { op: 'addElement', pageId: page.id, element: sEl },
    ]);
  };

  const insertUploadedAsset = (asset: DesignUploadedAsset, asSticker = false) => {
    const maxDim = Math.round(Math.min(project.width, project.height) * 0.45);
    const ratio = asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 1;
    const w = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
    const h = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;

    const el: DesignImageElement = {
      id: createDesignId('img'),
      name: asset.name,
      kind: 'image',
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: Math.max(80, w),
      height: Math.max(80, h),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      src: asset.src,
      fit: asSticker ? 'contain' : 'cover',
      filters: { ...DEFAULT_IMAGE_FILTERS },
      stickerStroke: asSticker ? { enabled: true, width: 12, color: '#ffffff' } : undefined,
      shadow: asSticker
        ? { enabled: true, color: 'rgba(0,0,0,0.45)', blur: 20, offsetX: 0, offsetY: 10 }
        : undefined,
    };
    applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el }]);
  };

  const RAIL_ITEMS: { id: DesignRailTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ai', label: 'AI Studio', icon: Sparkles },
    { id: 'templates', label: 'Templates', icon: LayoutTemplate },
    { id: 'stock', label: 'صور Stock', icon: ImageIcon },
    { id: 'elements', label: 'Elements', icon: Shapes },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'uploads', label: 'Uploads', icon: Upload },
    { id: 'background', label: 'Backdrop', icon: Palette },
    { id: 'layers', label: 'Layers', icon: Layers },
  ];

  // Reverse layer order for display (top-most layer at top of stack)
  const displayLayers = [...page.elements].reverse();

  return (
    <div className="flex h-full shrink-0 bg-[#09090b] border-r border-white/10">
      {/* Narrow Icon Rail */}
      <nav
        aria-label="Design Tools"
        className="w-16 bg-[#000000] border-r border-white/10 flex flex-col items-center py-2.5 gap-1.5 shrink-0"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = drawerOpen && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabClick(item.id)}
              className={`w-12 py-2 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Expandable Tool Drawer */}
      {drawerOpen && (
        <aside className="w-72 md:w-80 bg-[#09090b] flex flex-col h-full overflow-hidden">
          <div className="h-10 px-3 border-b border-white/10 flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-white tracking-wide">
              {RAIL_ITEMS.find((r) => r.id === activeTab)?.label}
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              title="Collapse drawer"
              className="w-6 h-6 rounded hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* AI STUDIO TAB */}
            {activeTab === 'ai' && (
              <DesignAiStudioPanel
                project={project}
                page={page}
                onFitToScreen={onFitToScreen}
              />
            )}

            {/* STOCK PHOTOS & VECTORS TAB */}
            {activeTab === 'stock' && (
              <DesignStockPanel project={project} page={page} />
            )}

            {/* TEMPLATES TAB */}
            {activeTab === 'templates' && (
              <>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['all', 'All'],
                      ['presentation', 'Decks'],
                      ['cv', 'CVs'],
                      ['social', 'Social'],
                      ['sticker', 'Stickers'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTplCategory(id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        tplCategory === id
                          ? 'bg-white text-black'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        const built = tpl.build();
                        loadProjectFresh(built);
                        onFitToScreen(built.width, built.height);
                      }}
                      className="text-left p-2.5 rounded-lg bg-black border border-white/10 hover:border-white/40 transition-colors group"
                    >
                      <div
                        className="w-full h-24 rounded-md mb-2 border border-white/10 flex items-center justify-center overflow-hidden relative"
                        style={
                          tpl.previewBg === 'transparent'
                            ? {
                                backgroundImage:
                                  'linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)',
                                backgroundSize: '16px 16px',
                                backgroundColor: '#18181b',
                              }
                            : { backgroundColor: tpl.previewBg }
                        }
                      >
                        <div
                          className="px-3 py-1.5 rounded border text-[11px] font-bold tracking-wide"
                          style={{
                            color: tpl.previewAccent,
                            borderColor: `${tpl.previewAccent}33`,
                            backgroundColor:
                              tpl.previewBg === '#ffffff' || tpl.previewBg === '#fafaf9'
                                ? 'rgba(9,9,11,0.06)'
                                : 'rgba(255,255,255,0.06)',
                          }}
                        >
                          {tpl.title}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-white truncate">
                          {tpl.title}
                        </span>
                        <span className="text-[10px] text-zinc-400 tabular-nums shrink-0">
                          {tpl.pageCount}p
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5">{tpl.subtitle}</p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* ELEMENTS & VECTOR ICONS TAB */}
            {activeTab === 'elements' && (
              <>
                <div>
                  <h3 className="text-[11px] font-semibold text-zinc-400 mb-2">
                    Basic Shapes
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SHAPE_CARDS.map((s) => (
                      <button
                        key={s.type}
                        type="button"
                        onClick={() => addShape(s.type)}
                        className="h-9 px-2.5 rounded-md bg-black border border-white/10 hover:border-white/40 text-xs text-zinc-200 flex items-center justify-between transition-colors"
                      >
                        <span>{s.label}</span>
                        <span className="w-3.5 h-3.5 bg-white/80 inline-block rounded-[2px]" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[11px] font-semibold text-zinc-400">
                      Vector Icons ({filteredIcons.length})
                    </h3>
                  </div>
                  <div className="relative mb-2.5">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={iconQuery}
                      onChange={(e) => setIconQuery(e.target.value)}
                      placeholder="Search icons..."
                      className="w-full h-8 pl-8 pr-2.5 rounded-md bg-black border border-white/10 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-white/35"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {filteredIcons.map((icon) => (
                      <button
                        key={icon.name}
                        type="button"
                        title={icon.label}
                        onClick={() => addIcon(icon.name, icon.label)}
                        className="h-12 rounded-md bg-black border border-white/10 hover:border-white/40 hover:bg-zinc-900 flex flex-col items-center justify-center gap-1 text-zinc-200 transition-colors"
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          {icon.primitives.map((prim, idx) => {
                            if (prim.tag === 'path') return <path key={idx} {...prim.attrs} />;
                            if (prim.tag === 'circle') return <circle key={idx} {...prim.attrs} />;
                            if (prim.tag === 'rect') return <rect key={idx} {...prim.attrs} />;
                            if (prim.tag === 'line') return <line key={idx} {...prim.attrs} />;
                            if (prim.tag === 'polygon') return <polygon key={idx} {...prim.attrs} />;
                            return <polyline key={idx} {...prim.attrs} />;
                          })}
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* TEXT TAB */}
            {activeTab === 'text' && (
              <>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => addTextPreset('heading')}
                    className="w-full py-2.5 px-3 rounded-lg bg-white text-black font-bold text-base text-left hover:bg-zinc-200 transition-colors"
                  >
                    Add a Heading
                  </button>
                  <button
                    type="button"
                    onClick={() => addTextPreset('subheading')}
                    className="w-full py-2 px-3 rounded-lg bg-black border border-white/15 text-white font-semibold text-sm text-left hover:border-white/40 transition-colors"
                  >
                    Add a Subheading
                  </button>
                  <button
                    type="button"
                    onClick={() => addTextPreset('body')}
                    className="w-full py-2 px-3 rounded-lg bg-black border border-white/10 text-zinc-300 text-xs text-left hover:border-white/35 transition-colors"
                  >
                    Add body text
                  </button>
                  <button
                    type="button"
                    dir="rtl"
                    onClick={() => addTextPreset('arabic')}
                    className="w-full py-2.5 px-3 rounded-lg bg-black border border-white/15 text-white font-bold text-sm text-right hover:border-white/40 transition-colors"
                  >
                    أضف عنواناً عربياً RTL
                  </button>
                </div>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <h3 className="text-[11px] font-semibold text-zinc-400">
                    Curated Font Pairings
                  </h3>
                  {DESIGN_FONT_PAIRINGS.map((pair) => (
                    <button
                      key={pair.id}
                      type="button"
                      onClick={() => addFontPairing(pair.id)}
                      dir={pair.dir}
                      className="w-full p-3 rounded-lg bg-black border border-white/10 hover:border-white/40 text-start transition-colors"
                    >
                      <div
                        className="text-base font-bold text-white truncate"
                        style={{ fontFamily: pair.headingFont }}
                      >
                        {pair.headingText}
                      </div>
                      <div
                        className="text-[11px] text-zinc-400 truncate mt-1"
                        style={{ fontFamily: pair.subFont }}
                      >
                        {pair.subText}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* UPLOADS TAB */}
            {activeTab === 'uploads' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void onUploadFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverUploads(true);
                  }}
                  onDragLeave={() => setDragOverUploads(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverUploads(false);
                    if (e.dataTransfer.files.length > 0) {
                      void onUploadFiles(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`p-5 rounded-lg border-2 border-dashed cursor-pointer flex flex-col items-center justify-center text-center gap-2 transition-colors ${
                    dragOverUploads
                      ? 'border-white bg-white/10'
                      : 'border-white/20 bg-black hover:border-white/40'
                  }`}
                >
                  <Upload className="w-5 h-5 text-white" />
                  <span className="text-xs font-medium text-white">
                    Upload or Drop Images
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    PNG, JPG, WebP, SVG · Saved locally in browser
                  </span>
                </div>

                {uploads.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-500">
                    No local uploads yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {uploads.map((asset) => (
                      <div
                        key={asset.id}
                        className="rounded-lg bg-black border border-white/10 overflow-hidden group"
                      >
                        <button
                          type="button"
                          onClick={() => insertUploadedAsset(asset, false)}
                          className="w-full h-24 bg-zinc-950 flex items-center justify-center overflow-hidden"
                        >
                          <img
                            src={asset.src}
                            alt={asset.name}
                            className="w-full h-full object-contain"
                          />
                        </button>
                        <div className="p-1.5 flex items-center justify-between gap-1 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() => insertUploadedAsset(asset, true)}
                            title="Add as Die-Cut Sticker with white outline"
                            className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-white hover:text-black text-[10px] text-zinc-300 flex items-center gap-1 transition-colors"
                          >
                            <Sticker className="w-3 h-3" />
                            <span>Sticker</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteUpload(asset.id)}
                            title="Remove upload"
                            className="p-1 rounded text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* BACKGROUND TAB */}
            {activeTab === 'background' && (
              <>
                <div>
                  <h3 className="text-[11px] font-semibold text-zinc-400 mb-2">
                    Transparency & Custom Color
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        applyDesignOperations([
                          {
                            op: 'setPageBackground',
                            pageId: page.id,
                            background: { type: 'transparent' },
                          },
                        ])
                      }
                      className={`h-9 px-3 rounded-md border text-xs flex-1 ${
                        page.background.type === 'transparent'
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-black text-zinc-200 border-white/15 hover:border-white/40'
                      }`}
                    >
                      Transparent (Sticker)
                    </button>
                    <label className="h-9 px-2.5 rounded-md bg-black border border-white/15 flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="color"
                        value={page.background.color || '#ffffff'}
                        onChange={(e) =>
                          applyDesignOperations([
                            {
                              op: 'setPageBackground',
                              pageId: page.id,
                              background: { type: 'solid', color: e.target.value },
                            },
                          ])
                        }
                        className="w-5 h-5 bg-transparent border-0 p-0 cursor-pointer"
                      />
                      <span className="text-[11px] text-zinc-300">Pick</span>
                    </label>
                  </div>
                </div>

                <div>
                  <h3 className="text-[11px] font-semibold text-zinc-400 mb-2">
                    Solid Swatches
                  </h3>
                  <div className="grid grid-cols-8 gap-1.5">
                    {CURATED_SOLID_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          applyDesignOperations([
                            {
                              op: 'setPageBackground',
                              pageId: page.id,
                              background: { type: 'solid', color: hex },
                            },
                          ])
                        }
                        title={hex}
                        className={`w-full aspect-square rounded border transition-transform hover:scale-105 ${
                          page.background.type === 'solid' && page.background.color === hex
                            ? 'border-white ring-1 ring-white'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-[11px] font-semibold text-zinc-400 mb-2">
                    Curated Gradients
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CURATED_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          applyDesignOperations([
                            {
                              op: 'setPageBackground',
                              pageId: page.id,
                              background: { type: 'gradient', gradient: g.value },
                            },
                          ])
                        }
                        className={`h-12 rounded-md border p-2 flex items-end text-[11px] font-medium text-white ${
                          page.background.type === 'gradient' &&
                          page.background.gradient === g.value
                            ? 'border-white ring-1 ring-white'
                            : 'border-white/15 hover:border-white/40'
                        }`}
                        style={{ backgroundImage: g.value }}
                      >
                        <span className="drop-shadow">{g.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <h3 className="text-[11px] font-semibold text-zinc-400">
                    Image Backdrop
                  </h3>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={bgImageUrlInput}
                      onChange={(e) => setBgImageUrlInput(e.target.value)}
                      placeholder="Paste image URL or data URI..."
                      className="flex-1 h-8 px-2.5 rounded-md bg-black border border-white/15 text-xs text-white placeholder:text-zinc-600 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!bgImageUrlInput.trim()) return;
                        applyDesignOperations([
                          {
                            op: 'setPageBackground',
                            pageId: page.id,
                            background: {
                              type: 'image',
                              imageUrl: bgImageUrlInput.trim(),
                              blur: 0,
                              opacity: 1,
                            },
                          },
                        ]);
                      }}
                      className="h-8 px-2.5 rounded-md bg-white text-black text-xs font-semibold"
                    >
                      Set
                    </button>
                  </div>
                  {page.background.type === 'image' && (
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Blur ({page.background.blur ?? 0}px)</span>
                        <input
                          type="range"
                          min={0}
                          max={30}
                          value={page.background.blur ?? 0}
                          onChange={(e) =>
                            applyDesignOperations([
                              {
                                op: 'setPageBackground',
                                pageId: page.id,
                                background: {
                                  ...page.background,
                                  blur: Number(e.target.value),
                                },
                              },
                            ])
                          }
                          className="w-32 accent-white"
                        />
                      </label>
                      <label className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Opacity ({Math.round((page.background.opacity ?? 1) * 100)}%)</span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={Math.round((page.background.opacity ?? 1) * 100)}
                          onChange={(e) =>
                            applyDesignOperations([
                              {
                                op: 'setPageBackground',
                                pageId: page.id,
                                background: {
                                  ...page.background,
                                  opacity: Number(e.target.value) / 100,
                                },
                              },
                            ])
                          }
                          className="w-32 accent-white"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* LAYERS TAB */}
            {activeTab === 'layers' && (
              <div className="space-y-1.5">
                {displayLayers.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    No layers on this page yet.
                  </p>
                ) : (
                  displayLayers.map((el: DesignElement) => {
                    const isSel = selectedIds.includes(el.id);
                    const label =
                      el.name ||
                      (el.kind === 'text'
                        ? el.text.slice(0, 22)
                        : el.kind === 'shape'
                          ? el.shapeType
                          : el.kind === 'icon'
                            ? el.iconName
                            : 'Image');
                    return (
                      <div
                        key={el.id}
                        onClick={() => setSelectedIds([el.id])}
                        className={`p-2 rounded-lg border flex items-center gap-2 cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-white/10 border-white text-white'
                            : 'bg-black border-white/10 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        <span className="text-zinc-500 shrink-0">
                          {el.kind === 'text' ? (
                            <Type className="w-3.5 h-3.5" />
                          ) : el.kind === 'image' ? (
                            <ImageIcon className="w-3.5 h-3.5" />
                          ) : (
                            <Shapes className="w-3.5 h-3.5" />
                          )}
                        </span>

                        {renamingLayerId === el.id ? (
                          <input
                            autoFocus
                            value={layerNameDraft}
                            onChange={(e) => setLayerNameDraft(e.target.value)}
                            onBlur={() => {
                              applyDesignOperations([
                                {
                                  op: 'updateElement',
                                  pageId: page.id,
                                  elementId: el.id,
                                  patch: { name: layerNameDraft.trim() || label },
                                },
                              ]);
                              setRenamingLayerId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                            }}
                            className="flex-1 bg-zinc-900 px-1.5 py-0.5 rounded text-xs text-white outline-none"
                          />
                        ) : (
                          <span
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setRenamingLayerId(el.id);
                              setLayerNameDraft(label);
                            }}
                            className="flex-1 text-xs truncate"
                            title="Double-click to rename"
                          >
                            {label}
                          </span>
                        )}

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            title="Bring Forward"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyDesignOperations([
                                {
                                  op: 'reorderElement',
                                  pageId: page.id,
                                  elementId: el.id,
                                  direction: 'forward',
                                },
                              ]);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Send Backward"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyDesignOperations([
                                {
                                  op: 'reorderElement',
                                  pageId: page.id,
                                  elementId: el.id,
                                  direction: 'backward',
                                },
                              ]);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title={el.hidden ? 'Show' : 'Hide'}
                            onClick={(e) => {
                              e.stopPropagation();
                              applyDesignOperations([
                                {
                                  op: 'updateElement',
                                  pageId: page.id,
                                  elementId: el.id,
                                  patch: { hidden: !el.hidden },
                                },
                              ]);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            {el.hidden ? (
                              <EyeOff className="w-3 h-3" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            title={el.locked ? 'Unlock' : 'Lock'}
                            onClick={(e) => {
                              e.stopPropagation();
                              applyDesignOperations([
                                {
                                  op: 'updateElement',
                                  pageId: page.id,
                                  elementId: el.id,
                                  patch: { locked: !el.locked },
                                },
                              ]);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            {el.locked ? (
                              <Lock className="w-3 h-3 text-white" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            title="Delete layer"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyDesignOperations([
                                {
                                  op: 'deleteElements',
                                  pageId: page.id,
                                  elementIds: [el.id],
                                },
                              ]);
                            }}
                            className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
