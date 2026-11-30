/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Curated multi-page & single-page templates, blank preset builder,
 * and curated background gradients/swatches for NL Design Studio.
 */

import {
  DESIGN_PRESETS,
  createDesignId,
  type DesignBackground,
  type DesignElement,
  type DesignIconElement,
  type DesignPage,
  type DesignPresetKind,
  type DesignProject,
  type DesignShapeElement,
  type DesignTextElement,
} from './design.types';

export interface DesignTemplateMeta {
  id: string;
  category: 'presentation' | 'cv' | 'social' | 'sticker';
  categoryLabel: string;
  title: string;
  subtitle: string;
  presetKind: DesignPresetKind;
  width: number;
  height: number;
  pageCount: number;
  previewBg: string;
  previewAccent: string;
  build: () => DesignProject;
}

export const CURATED_SOLID_SWATCHES: string[] = [
  '#09090b',
  '#18181b',
  '#ffffff',
  '#f4f4f5',
  '#fafaf9',
  '#0f172a',
  '#1e1b4b',
  '#14532d',
  '#7f1d1d',
  '#78350f',
  '#eab308',
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f97316',
  '#ec4899',
];

export const CURATED_GRADIENTS: { id: string; label: string; value: string }[] = [
  { id: 'obsidian', label: 'Obsidian', value: 'linear-gradient(135deg, #09090b 0%, #27272a 100%)' },
  { id: 'midnight', label: 'Midnight', value: 'linear-gradient(135deg, #020617 0%, #1e293b 55%, #0f172a 100%)' },
  { id: 'pearl', label: 'Pearl', value: 'linear-gradient(135deg, #ffffff 0%, #e4e4e7 100%)' },
  { id: 'ivory', label: 'Warm Ivory', value: 'linear-gradient(135deg, #fafaf9 0%, #e7e5e4 100%)' },
  { id: 'ocean', label: 'Deep Ocean', value: 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)' },
  { id: 'sunset', label: 'Amber Dusk', value: 'linear-gradient(135deg, #18181b 0%, #9a3412 55%, #f59e0b 100%)' },
  { id: 'emerald', label: 'Forest', value: 'linear-gradient(135deg, #052e16 0%, #047857 100%)' },
  { id: 'crimson', label: 'Crimson Noir', value: 'linear-gradient(135deg, #18181b 0%, #7f1d1d 100%)' },
  { id: 'indigo', label: 'Cobalt Glow', value: 'linear-gradient(135deg, #1e1b4b 0%, #4338ca 55%, #06b6d4 100%)' },
  { id: 'gold', label: 'Champagne', value: 'linear-gradient(135deg, #1c1917 0%, #78350f 60%, #d97706 100%)' },
];

function txt(partial: Partial<DesignTextElement> & Pick<DesignTextElement, 'text' | 'x' | 'y' | 'width' | 'height'>): DesignTextElement {
  return {
    id: createDesignId('txt'),
    kind: 'text',
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    fontFamily: '"Cairo", "Readex Pro", sans-serif',
    fontSize: 42,
    fontWeight: 700,
    italic: false,
    underline: false,
    color: '#ffffff',
    align: 'left',
    dir: 'auto',
    lineHeight: 1.25,
    letterSpacing: 0,
    ...partial,
  };
}

function shp(
  partial: Partial<DesignShapeElement> &
    Pick<DesignShapeElement, 'shapeType' | 'x' | 'y' | 'width' | 'height' | 'fill'>,
): DesignShapeElement {
  return {
    id: createDesignId('shp'),
    kind: 'shape',
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    borderRadius: 0,
    ...partial,
  };
}

function ico(
  partial: Partial<DesignIconElement> &
    Pick<DesignIconElement, 'iconName' | 'x' | 'y' | 'width' | 'height' | 'color'>,
): DesignIconElement {
  return {
    id: createDesignId('ico'),
    kind: 'icon',
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    strokeWidth: 2,
    ...partial,
  };
}

export function createBlankProject(presetKind: DesignPresetKind = 'presentation'): DesignProject {
  const spec = DESIGN_PRESETS.find((p) => p.kind === presetKind) ?? DESIGN_PRESETS[0];
  const bg: DesignBackground = spec.transparentDefault
    ? { type: 'transparent' }
    : { type: 'solid', color: '#ffffff' };
  const initialElements: DesignElement[] = spec.transparentDefault
    ? [
        shp({
          name: 'Sticker Badge',
          shapeType: 'pill',
          x: 212,
          y: 352,
          width: 600,
          height: 220,
          fill: '#18181b',
          strokeColor: '#ffffff',
          strokeWidth: 18,
          shadow: { enabled: true, color: 'rgba(0,0,0,0.4)', blur: 24, offsetX: 0, offsetY: 12 },
        }),
        txt({
          name: 'Sticker Label',
          text: 'NL STUDIO',
          x: 242,
          y: 412,
          width: 540,
          height: 110,
          fontFamily: '"Bebas Neue", "Cairo", sans-serif',
          fontSize: 88,
          fontWeight: 800,
          color: '#ffffff',
          align: 'center',
          dir: 'ltr',
          letterSpacing: 4,
        }),
      ]
    : [
        txt({
          name: 'Title',
          text: spec.kind === 'cv' ? 'الاسم الكامل' : 'Double-click to edit title',
          x: Math.round(spec.width * 0.1),
          y: Math.round(spec.height * 0.36),
          width: Math.round(spec.width * 0.8),
          height: 120,
          fontSize: Math.round(Math.min(spec.width, spec.height) * 0.065),
          fontWeight: 800,
          color: '#09090b',
          align: 'center',
          dir: spec.kind === 'cv' ? 'rtl' : 'auto',
        }),
        txt({
          name: 'Subtitle',
          text: spec.kind === 'cv' ? 'المسمى الوظيفي · نبذة مختصرة' : 'Start designing with shapes, icons, typography & uploads',
          x: Math.round(spec.width * 0.15),
          y: Math.round(spec.height * 0.48),
          width: Math.round(spec.width * 0.7),
          height: 80,
          fontSize: Math.round(Math.min(spec.width, spec.height) * 0.028),
          fontWeight: 500,
          color: '#52525b',
          align: 'center',
          dir: spec.kind === 'cv' ? 'rtl' : 'auto',
        }),
      ];

  return {
    id: createDesignId('proj'),
    title: `Untitled ${spec.label}`,
    presetKind: spec.kind,
    width: spec.width,
    height: spec.height,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Page 1',
        background: bg,
        elements: initialElements,
      },
    ],
  };
}

function buildBusinessPitchDeck(): DesignProject {
  const slide1: DesignPage = {
    id: createDesignId('page'),
    name: '01 Cover',
    background: { type: 'gradient', gradient: 'linear-gradient(135deg, #09090b 0%, #18181b 60%, #27272a 100%)' },
    elements: [
      shp({ name: 'Top Accent', shapeType: 'rect', x: 120, y: 120, width: 96, height: 8, fill: '#ffffff' }),
      txt({
        name: 'Kicker',
        text: 'SERIES A INVESTOR DECK · 2026',
        x: 120,
        y: 160,
        width: 800,
        height: 44,
        fontFamily: '"Share Tech Mono", monospace',
        fontSize: 22,
        fontWeight: 400,
        color: '#a1a1aa',
        letterSpacing: 3,
      }),
      txt({
        name: 'Hero Title',
        text: 'Building Next-Gen Creative Infrastructure',
        x: 120,
        y: 300,
        width: 1180,
        height: 300,
        fontFamily: '"Plus Jakarta Sans", "Cairo", sans-serif',
        fontSize: 96,
        fontWeight: 800,
        color: '#ffffff',
        lineHeight: 1.08,
      }),
      txt({
        name: 'Deck Subtitle',
        text: 'Zero-latency workflows, browser-native rendering, and deterministic export pipelines designed for modern creative teams.',
        x: 120,
        y: 650,
        width: 960,
        height: 120,
        fontFamily: '"Inter", sans-serif',
        fontSize: 32,
        fontWeight: 400,
        color: '#d4d4d8',
        lineHeight: 1.45,
      }),
      shp({ name: 'Right Monolith', shapeType: 'rounded_rect', x: 1420, y: 120, width: 380, height: 840, fill: '#141418', strokeColor: '#3f3f46', strokeWidth: 2, borderRadius: 28 }),
      ico({ name: 'Mark', iconName: 'layers', x: 1550, y: 440, width: 120, height: 120, color: '#ffffff', strokeWidth: 1.5 }),
      txt({ name: 'Slide Foot', text: 'CONFIDENTIAL · NL STUDIO', x: 120, y: 940, width: 600, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 20, fontWeight: 400, color: '#71717a', letterSpacing: 2 }),
    ],
  };

  const slide2: DesignPage = {
    id: createDesignId('page'),
    name: '02 Problem',
    background: { type: 'solid', color: '#fafafa' },
    elements: [
      txt({ name: 'Label', text: '02 · THE PROBLEM', x: 120, y: 110, width: 500, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 22, fontWeight: 600, color: '#71717a', letterSpacing: 3 }),
      txt({ name: 'Headline', text: 'Creative Teams Lose 40% of Their Week Switching Tools', x: 120, y: 180, width: 1560, height: 160, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 66, fontWeight: 800, color: '#09090b', lineHeight: 1.15 }),
      shp({ name: 'Card 1', shapeType: 'rounded_rect', x: 120, y: 420, width: 520, height: 480, fill: '#ffffff', strokeColor: '#e4e4e7', strokeWidth: 2, borderRadius: 24 }),
      ico({ name: 'Icon 1', iconName: 'clock', x: 164, y: 470, width: 52, height: 52, color: '#09090b' }),
      txt({ name: 'C1 Title', text: 'Fragmented Assets', x: 164, y: 560, width: 430, height: 60, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 34, fontWeight: 700, color: '#09090b' }),
      txt({ name: 'C1 Body', text: 'Decks, graphics, and brand tokens sit across 6 incompatible cloud silos with broken fonts.', x: 164, y: 636, width: 430, height: 160, fontFamily: '"Inter", sans-serif', fontSize: 24, fontWeight: 400, color: '#52525b', lineHeight: 1.5 }),
      shp({ name: 'Card 2', shapeType: 'rounded_rect', x: 700, y: 420, width: 520, height: 480, fill: '#ffffff', strokeColor: '#e4e4e7', strokeWidth: 2, borderRadius: 24 }),
      ico({ name: 'Icon 2', iconName: 'shield', x: 744, y: 470, width: 52, height: 52, color: '#09090b' }),
      txt({ name: 'C2 Title', text: 'Cloud Lock-In', x: 744, y: 560, width: 430, height: 60, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 34, fontWeight: 700, color: '#09090b' }),
      txt({ name: 'C2 Body', text: 'Sensitive client decks require forced cloud uploads before even exporting a clean PDF.', x: 744, y: 636, width: 430, height: 160, fontFamily: '"Inter", sans-serif', fontSize: 24, fontWeight: 400, color: '#52525b', lineHeight: 1.5 }),
      shp({ name: 'Card 3', shapeType: 'rounded_rect', x: 1280, y: 420, width: 520, height: 480, fill: '#09090b', borderRadius: 24 }),
      ico({ name: 'Icon 3', iconName: 'bolt', x: 1324, y: 470, width: 52, height: 52, color: '#ffffff' }),
      txt({ name: 'C3 Title', text: 'Slow Iteration', x: 1324, y: 560, width: 430, height: 60, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 34, fontWeight: 700, color: '#ffffff' }),
      txt({ name: 'C3 Body', text: 'Heavy web suites lag on multi-page Arabic & Latin typography exports.', x: 1324, y: 636, width: 430, height: 160, fontFamily: '"Inter", sans-serif', fontSize: 24, fontWeight: 400, color: '#d4d4d8', lineHeight: 1.5 }),
    ],
  };

  const slide3: DesignPage = {
    id: createDesignId('page'),
    name: '03 Solution',
    background: { type: 'solid', color: '#09090b' },
    elements: [
      txt({ name: 'Label', text: '03 · THE SOLUTION', x: 120, y: 110, width: 500, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 22, fontWeight: 600, color: '#a1a1aa', letterSpacing: 3 }),
      txt({ name: 'Headline', text: 'Unified Canvas. Local-First Speed.', x: 120, y: 185, width: 1200, height: 120, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 72, fontWeight: 800, color: '#ffffff' }),
      shp({ name: 'Left Panel', shapeType: 'rounded_rect', x: 120, y: 360, width: 820, height: 560, fill: '#18181b', strokeColor: '#27272a', strokeWidth: 2, borderRadius: 28 }),
      txt({ name: 'Stat 1', text: '60 FPS', x: 180, y: 440, width: 700, height: 130, fontFamily: '"Bebas Neue", sans-serif', fontSize: 120, fontWeight: 700, color: '#ffffff' }),
      txt({ name: 'Stat 1 Sub', text: 'Interactive Canvas Engine with Magnetic Smart Snapping & Vector Export', x: 180, y: 580, width: 680, height: 120, fontFamily: '"Inter", sans-serif', fontSize: 30, fontWeight: 400, color: '#a1a1aa', lineHeight: 1.4 }),
      shp({ name: 'Right Panel', shapeType: 'rounded_rect', x: 980, y: 360, width: 820, height: 560, fill: '#ffffff', borderRadius: 28 }),
      txt({ name: 'Stat 2', text: '100% LOCAL', x: 1040, y: 440, width: 700, height: 130, fontFamily: '"Bebas Neue", sans-serif', fontSize: 120, fontWeight: 700, color: '#09090b' }),
      txt({ name: 'Stat 2 Sub', text: 'IndexedDB storage, PNG/SVG/PDF export directly in the browser without server latency.', x: 1040, y: 580, width: 680, height: 120, fontFamily: '"Inter", sans-serif', fontSize: 30, fontWeight: 400, color: '#52525b', lineHeight: 1.4 }),
    ],
  };

  const slide4: DesignPage = {
    id: createDesignId('page'),
    name: '04 Traction',
    background: { type: 'solid', color: '#ffffff' },
    elements: [
      txt({ name: 'Label', text: '04 · KEY METRICS', x: 120, y: 110, width: 500, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 22, fontWeight: 600, color: '#71717a', letterSpacing: 3 }),
      txt({ name: 'Headline', text: 'Proven Velocity Across Teams', x: 120, y: 180, width: 1200, height: 110, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 70, fontWeight: 800, color: '#09090b' }),
      shp({ name: 'Divider', shapeType: 'line', x: 120, y: 330, width: 1680, height: 4, fill: '#e4e4e7' }),
      txt({ name: 'M1', text: '3.4x', x: 120, y: 420, width: 480, height: 140, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 112, fontWeight: 800, color: '#09090b' }),
      txt({ name: 'M1L', text: 'Faster deck turnaround from brief to export', x: 120, y: 570, width: 440, height: 90, fontFamily: '"Inter", sans-serif', fontSize: 26, fontWeight: 500, color: '#52525b' }),
      txt({ name: 'M2', text: '99.4%', x: 700, y: 420, width: 480, height: 140, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 112, fontWeight: 800, color: '#09090b' }),
      txt({ name: 'M2L', text: 'Typography fidelity across Arabic & Latin PDFs', x: 700, y: 570, width: 440, height: 90, fontFamily: '"Inter", sans-serif', fontSize: 26, fontWeight: 500, color: '#52525b' }),
      txt({ name: 'M3', text: '0 ms', x: 1280, y: 420, width: 480, height: 140, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 112, fontWeight: 800, color: '#09090b' }),
      txt({ name: 'M3L', text: 'Server upload wait time for private client files', x: 1280, y: 570, width: 440, height: 90, fontFamily: '"Inter", sans-serif', fontSize: 26, fontWeight: 500, color: '#52525b' }),
      shp({ name: 'Bar', shapeType: 'rounded_rect', x: 120, y: 760, width: 1680, height: 140, fill: '#09090b', borderRadius: 20 }),
      txt({ name: 'BarTxt', text: 'Q4 MILESTONE: FULL MULTILINGUAL DESIGN SUITE LAUNCHED', x: 180, y: 808, width: 1400, height: 50, fontFamily: '"Share Tech Mono", monospace', fontSize: 28, fontWeight: 600, color: '#ffffff', letterSpacing: 2 }),
    ],
  };

  const slide5: DesignPage = {
    id: createDesignId('page'),
    name: '05 Closing',
    background: { type: 'solid', color: '#09090b' },
    elements: [
      ico({ name: 'Rocket', iconName: 'rocket', x: 896, y: 240, width: 128, height: 128, color: '#ffffff', strokeWidth: 1.5 }),
      txt({ name: 'Thank You', text: 'Let’s Build Together.', x: 260, y: 420, width: 1400, height: 140, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 96, fontWeight: 800, color: '#ffffff', align: 'center' }),
      txt({ name: 'Contact', text: 'hello@nlstudio.design  ·  /NL/design', x: 360, y: 590, width: 1200, height: 60, fontFamily: '"Share Tech Mono", monospace', fontSize: 30, fontWeight: 400, color: '#a1a1aa', align: 'center', letterSpacing: 2 }),
      shp({ name: 'Pill', shapeType: 'pill', x: 760, y: 720, width: 400, height: 76, fill: '#ffffff' }),
      txt({ name: 'CTA', text: 'PRESENTATION COMPLETE', x: 760, y: 740, width: 400, height: 40, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 22, fontWeight: 700, color: '#09090b', align: 'center', letterSpacing: 1 }),
    ],
  };

  return {
    id: createDesignId('proj'),
    title: 'Business Pitch Deck',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    updatedAt: Date.now(),
    pages: [slide1, slide2, slide3, slide4, slide5],
  };
}

function buildMinimalistDarkDeck(): DesignProject {
  const mkSlide = (num: string, title: string, sub: string, iconName: string, invert = false): DesignPage => ({
    id: createDesignId('page'),
    name: `${num} ${title.slice(0, 14)}`,
    background: { type: 'solid', color: invert ? '#f4f4f5' : '#09090b' },
    elements: [
      txt({
        name: 'Index',
        text: `${num} / 04`,
        x: 130,
        y: 110,
        width: 300,
        height: 44,
        fontFamily: '"Share Tech Mono", monospace',
        fontSize: 24,
        fontWeight: 500,
        color: invert ? '#52525b' : '#71717a',
      }),
      shp({
        name: 'Frame',
        shapeType: 'rounded_rect',
        x: 1260,
        y: 160,
        width: 530,
        height: 760,
        fill: invert ? '#09090b' : '#18181b',
        strokeColor: invert ? '#09090b' : '#27272a',
        strokeWidth: 2,
        borderRadius: 32,
      }),
      ico({
        name: 'Icon',
        iconName,
        x: 1445,
        y: 460,
        width: 160,
        height: 160,
        color: '#ffffff',
        strokeWidth: 1.4,
      }),
      txt({
        name: 'Headline',
        text: title,
        x: 130,
        y: 340,
        width: 1020,
        height: 240,
        fontFamily: '"Playfair Display", "Amiri", serif',
        fontSize: 92,
        fontWeight: 700,
        color: invert ? '#09090b' : '#ffffff',
        lineHeight: 1.1,
      }),
      txt({
        name: 'Body',
        text: sub,
        x: 130,
        y: 620,
        width: 960,
        height: 160,
        fontFamily: '"Plus Jakarta Sans", sans-serif',
        fontSize: 30,
        fontWeight: 400,
        color: invert ? '#3f3f46' : '#a1a1aa',
        lineHeight: 1.5,
      }),
    ],
  });

  return {
    id: createDesignId('proj'),
    title: 'Minimalist Dark Deck',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    updatedAt: Date.now(),
    pages: [
      mkSlide('01', 'Form Follows Restraint.', 'A monochrome visual system built around negative space, editorial contrast, and quiet clarity.', 'compass', false),
      mkSlide('02', 'Precision Typography.', 'Balancing classical serif hierarchy with crisp tabular numerals for executive storytelling.', 'pen-tool', false),
      mkSlide('03', 'Contrast Shift.', 'Alternating luminance anchors attention between narrative claims and quantitative evidence.', 'sun', true),
      mkSlide('04', 'Ready to Ship.', 'Export every slide to vector SVG or high-DPI multi-page PDF in a single click.', 'check-circle', false),
    ],
  };
}

function buildEducationalSlides(): DesignProject {
  const mkArabicSlide = (num: string, title: string, body: string, bgColor: string, dark: boolean, iconName: string): DesignPage => ({
    id: createDesignId('page'),
    name: `${num}`,
    background: { type: 'solid', color: bgColor },
    elements: [
      shp({ name: 'Top Band', shapeType: 'rect', x: 0, y: 0, width: 1920, height: 24, fill: dark ? '#ffffff' : '#09090b' }),
      shp({ name: 'Badge', shapeType: 'pill', x: 1520, y: 110, width: 260, height: 64, fill: dark ? '#27272a' : '#e4e4e7' }),
      txt({
        name: 'Slide Num',
        text: `الدرس · ${num}`,
        x: 1520,
        y: 124,
        width: 260,
        height: 44,
        fontFamily: '"Cairo", sans-serif',
        fontSize: 26,
        fontWeight: 700,
        color: dark ? '#ffffff' : '#09090b',
        align: 'center',
        dir: 'rtl',
      }),
      ico({
        name: 'Visual Icon',
        iconName,
        x: 160,
        y: 340,
        width: 280,
        height: 280,
        color: dark ? '#ffffff' : '#09090b',
        strokeWidth: 1.3,
      }),
      txt({
        name: 'Title',
        text: title,
        x: 560,
        y: 310,
        width: 1220,
        height: 180,
        fontFamily: '"Cairo", "Readex Pro", sans-serif',
        fontSize: 78,
        fontWeight: 800,
        color: dark ? '#ffffff' : '#09090b',
        align: 'right',
        dir: 'rtl',
        lineHeight: 1.25,
      }),
      txt({
        name: 'Description',
        text: body,
        x: 560,
        y: 520,
        width: 1220,
        height: 260,
        fontFamily: '"Tajawal", "Cairo", sans-serif',
        fontSize: 36,
        fontWeight: 500,
        color: dark ? '#d4d4d8' : '#3f3f46',
        align: 'right',
        dir: 'rtl',
        lineHeight: 1.6,
      }),
    ],
  });

  return {
    id: createDesignId('proj'),
    title: 'عرض تعليمي متكامل',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    updatedAt: Date.now(),
    pages: [
      mkArabicSlide('01', 'مبادئ التصميم الجرافيكي الحديث', 'مقدمة شاملة حول التوازن البصري، الشبكات الهندسية، واختيار الخطوط العربية واللاتينية.', '#09090b', true, 'book'),
      mkArabicSlide('02', 'التسلسل الهرمي للطباعة', 'كيف نوجه عين القارئ من العنوان الرئيسي إلى التفاصيل الدقيقة عبر الوزن والحجم والتباين.', '#ffffff', false, 'layers'),
      mkArabicSlide('03', 'قوة المساحات الفارغة', 'المساحة السلبية تمنح المحتوى وضوحاً وتبرز الفكرة المحورية دون تشتيت بصري.', '#18181b', true, 'compass'),
      mkArabicSlide('04', 'الخلاصة والتطبيق العملي', 'جرّب تعديل النصوص والأشكال مباشرة على لوحة العمل ثم صدّر العرض بصيغة PDF.', '#f4f4f5', false, 'graduation'),
    ],
  };
}

function buildArabicRtlCv(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'سيرة ذاتية عصرية RTL',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'الصفحة 1',
        background: { type: 'solid', color: '#ffffff' },
        elements: [
          // Right dark sidebar (RTL layout)
          shp({ name: 'Sidebar', shapeType: 'rect', x: 820, y: 0, width: 420, height: 1754, fill: '#09090b' }),
          shp({ name: 'Avatar Circle', shapeType: 'circle', x: 940, y: 90, width: 180, height: 180, fill: '#18181b', strokeColor: '#ffffff', strokeWidth: 4 }),
          ico({ name: 'Avatar Icon', iconName: 'user', x: 990, y: 140, width: 80, height: 80, color: '#ffffff', strokeWidth: 1.6 }),
          txt({ name: 'Name', text: 'نور الدين المباركي', x: 850, y: 310, width: 360, height: 90, fontFamily: '"Cairo", sans-serif', fontSize: 38, fontWeight: 800, color: '#ffffff', align: 'center', dir: 'rtl' }),
          txt({ name: 'Role', text: 'مهندس برمجيات ومصمم منتجات', x: 850, y: 390, width: 360, height: 50, fontFamily: '"Tajawal", sans-serif', fontSize: 21, fontWeight: 500, color: '#a1a1aa', align: 'center', dir: 'rtl' }),

          shp({ name: 'Side Div 1', shapeType: 'line', x: 860, y: 480, width: 340, height: 2, fill: '#27272a' }),
          txt({ name: 'Contact Heading', text: 'معلومات التواصل', x: 860, y: 510, width: 340, height: 48, fontFamily: '"Cairo", sans-serif', fontSize: 24, fontWeight: 700, color: '#ffffff', align: 'right', dir: 'rtl' }),
          ico({ name: 'Mail Icon', iconName: 'mail', x: 1170, y: 580, width: 26, height: 26, color: '#a1a1aa' }),
          txt({ name: 'Mail', text: 'contact@noureddin.dev', x: 860, y: 576, width: 290, height: 36, fontFamily: '"Inter", sans-serif', fontSize: 18, fontWeight: 400, color: '#d4d4d8', align: 'right', dir: 'ltr' }),
          ico({ name: 'Phone Icon', iconName: 'phone', x: 1170, y: 636, width: 26, height: 26, color: '#a1a1aa' }),
          txt({ name: 'Phone', text: '+212 600 000 000', x: 860, y: 632, width: 290, height: 36, fontFamily: '"Inter", sans-serif', fontSize: 18, fontWeight: 400, color: '#d4d4d8', align: 'right', dir: 'ltr' }),
          ico({ name: 'Loc Icon', iconName: 'map-pin', x: 1170, y: 692, width: 26, height: 26, color: '#a1a1aa' }),
          txt({ name: 'Loc', text: 'الدار البيضاء، المغرب', x: 860, y: 688, width: 290, height: 36, fontFamily: '"Tajawal", sans-serif', fontSize: 19, fontWeight: 400, color: '#d4d4d8', align: 'right', dir: 'rtl' }),

          shp({ name: 'Side Div 2', shapeType: 'line', x: 860, y: 780, width: 340, height: 2, fill: '#27272a' }),
          txt({ name: 'Skills Heading', text: 'المهارات الأساسية', x: 860, y: 810, width: 340, height: 48, fontFamily: '"Cairo", sans-serif', fontSize: 24, fontWeight: 700, color: '#ffffff', align: 'right', dir: 'rtl' }),
          txt({ name: 'Skills List', text: '• TypeScript & React\n• UI / UX Systems\n• Canvas & WebGL Graphics\n• Arabic Typography\n• Product Architecture', x: 860, y: 876, width: 340, height: 320, fontFamily: '"Cairo", sans-serif', fontSize: 21, fontWeight: 500, color: '#e4e4e7', align: 'right', dir: 'rtl', lineHeight: 1.9 }),

          shp({ name: 'Side Div 3', shapeType: 'line', x: 860, y: 1240, width: 340, height: 2, fill: '#27272a' }),
          txt({ name: 'Lang Heading', text: 'اللغات', x: 860, y: 1270, width: 340, height: 48, fontFamily: '"Cairo", sans-serif', fontSize: 24, fontWeight: 700, color: '#ffffff', align: 'right', dir: 'rtl' }),
          txt({ name: 'Lang List', text: 'العربية (اللغة الأم)\nالإنجليزية (إتقان تام)\nالفرنسية (متقدم)', x: 860, y: 1336, width: 340, height: 180, fontFamily: '"Tajawal", sans-serif', fontSize: 21, fontWeight: 500, color: '#d4d4d8', align: 'right', dir: 'rtl', lineHeight: 1.85 }),

          // Main left content column
          txt({ name: 'Summary Title', text: 'الملخص المهني', x: 70, y: 100, width: 680, height: 52, fontFamily: '"Cairo", sans-serif', fontSize: 30, fontWeight: 800, color: '#09090b', align: 'right', dir: 'rtl' }),
          shp({ name: 'Rule 1', shapeType: 'rect', x: 590, y: 162, width: 160, height: 4, fill: '#09090b' }),
          txt({
            name: 'Summary Body',
            text: 'مهندس واجهات أمامية ومصمم منتجات رقمية بخبرة تتجاوز 6 سنوات في بناء تطبيقات الويب التفاعلية، أنظمة التصميم متعددة اللغات، وأدوات الوسائط المحلية فائقة السرعة.',
            x: 70,
            y: 196,
            width: 680,
            height: 180,
            fontFamily: '"Tajawal", "Cairo", sans-serif',
            fontSize: 23,
            fontWeight: 500,
            color: '#3f3f46',
            align: 'right',
            dir: 'rtl',
            lineHeight: 1.7,
          }),

          txt({ name: 'Exp Title', text: 'الخبرات العملية', x: 70, y: 420, width: 680, height: 52, fontFamily: '"Cairo", sans-serif', fontSize: 30, fontWeight: 800, color: '#09090b', align: 'right', dir: 'rtl' }),
          shp({ name: 'Rule 2', shapeType: 'rect', x: 590, y: 482, width: 160, height: 4, fill: '#09090b' }),

          txt({ name: 'Exp 1 Role', text: 'مطور رئيسي للواجهات والتصميم — NL Studio', x: 70, y: 524, width: 680, height: 44, fontFamily: '"Cairo", sans-serif', fontSize: 24, fontWeight: 700, color: '#09090b', align: 'right', dir: 'rtl' }),
          txt({ name: 'Exp 1 Date', text: '2023 — الآن', x: 70, y: 570, width: 680, height: 34, fontFamily: '"Tajawal", sans-serif', fontSize: 19, fontWeight: 600, color: '#71717a', align: 'right', dir: 'rtl' }),
          txt({ name: 'Exp 1 Desc', text: '• تطوير استوديو تصميم وعروض تقديمية يعمل بالكامل داخل المتصفح.\n• بناء محرك تصدير PDF و SVG عالي الدقة مع دعم كامل للخطوط العربية.\n• قيادة تصميم واجهات أحادية اللون سريعة الاستجابة.', x: 70, y: 616, width: 680, height: 190, fontFamily: '"Tajawal", sans-serif', fontSize: 21, fontWeight: 400, color: '#3f3f46', align: 'right', dir: 'rtl', lineHeight: 1.75 }),

          txt({ name: 'Exp 2 Role', text: 'مصمم ومطور تطبيقات ويب — Creative Labs', x: 70, y: 846, width: 680, height: 44, fontFamily: '"Cairo", sans-serif', fontSize: 24, fontWeight: 700, color: '#09090b', align: 'right', dir: 'rtl' }),
          txt({ name: 'Exp 2 Date', text: '2020 — 2023', x: 70, y: 892, width: 680, height: 34, fontFamily: '"Tajawal", sans-serif', fontSize: 19, fontWeight: 600, color: '#71717a', align: 'right', dir: 'rtl' }),
          txt({ name: 'Exp 2 Desc', text: '• بناء مكتبة مكونات تفاعلية متوافقة مع RTL و LTR.\n• تحسين أداء الرسم على Canvas وتقليل زمن التحميل بنسبة 58%.', x: 70, y: 938, width: 680, height: 150, fontFamily: '"Tajawal", sans-serif', fontSize: 21, fontWeight: 400, color: '#3f3f46', align: 'right', dir: 'rtl', lineHeight: 1.75 }),

          txt({ name: 'Edu Title', text: 'التعليم والشهادات', x: 70, y: 1140, width: 680, height: 52, fontFamily: '"Cairo", sans-serif', fontSize: 30, fontWeight: 800, color: '#09090b', align: 'right', dir: 'rtl' }),
          shp({ name: 'Rule 3', shapeType: 'rect', x: 590, y: 1202, width: 160, height: 4, fill: '#09090b' }),
          txt({ name: 'Edu 1', text: 'بكالوريوس في هندسة البرمجيات وعلوم الحاسوب', x: 70, y: 1242, width: 680, height: 44, fontFamily: '"Cairo", sans-serif', fontSize: 23, fontWeight: 700, color: '#09090b', align: 'right', dir: 'rtl' }),
          txt({ name: 'Edu 1 Sub', text: 'جامعة الحسن الثاني · الدار البيضاء · 2016 — 2020', x: 70, y: 1292, width: 680, height: 40, fontFamily: '"Tajawal", sans-serif', fontSize: 20, fontWeight: 400, color: '#52525b', align: 'right', dir: 'rtl' }),
        ],
      },
    ],
  };
}

function buildExecutiveTwoColumnCv(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Executive Two-Column CV',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Resume Page 1',
        background: { type: 'solid', color: '#fafaf9' },
        elements: [
          shp({ name: 'Header Band', shapeType: 'rect', x: 0, y: 0, width: 1240, height: 310, fill: '#09090b' }),
          txt({ name: 'Full Name', text: 'ALEXANDER VANCE', x: 90, y: 82, width: 1060, height: 90, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 64, fontWeight: 800, color: '#ffffff', letterSpacing: 2 }),
          txt({ name: 'Title', text: 'VP OF PRODUCT DESIGN & SYSTEMS ARCHITECTURE', x: 90, y: 180, width: 1060, height: 44, fontFamily: '"Share Tech Mono", monospace', fontSize: 22, fontWeight: 400, color: '#a1a1aa', letterSpacing: 3 }),
          txt({ name: 'Contact Line', text: 'alex@vance.studio   ·   +1 (415) 555-0194   ·   San Francisco, CA', x: 90, y: 238, width: 1060, height: 36, fontFamily: '"Inter", sans-serif', fontSize: 19, fontWeight: 400, color: '#d4d4d8' }),

          // Left column
          txt({ name: 'Profile H', text: 'EXECUTIVE SUMMARY', x: 90, y: 380, width: 640, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 20, fontWeight: 700, color: '#09090b', letterSpacing: 2 }),
          shp({ name: 'L1', shapeType: 'line', x: 90, y: 428, width: 640, height: 2, fill: '#d4d4d8' }),
          txt({ name: 'Profile P', text: 'Design executive with 11+ years scaling creative software platforms, multi-million user design systems, and zero-latency browser tools.', x: 90, y: 454, width: 640, height: 150, fontFamily: '"Inter", sans-serif', fontSize: 21, fontWeight: 400, color: '#3f3f46', lineHeight: 1.6 }),

          txt({ name: 'Exp H', text: 'EXPERIENCE', x: 90, y: 650, width: 640, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 20, fontWeight: 700, color: '#09090b', letterSpacing: 2 }),
          shp({ name: 'L2', shapeType: 'line', x: 90, y: 698, width: 640, height: 2, fill: '#d4d4d8' }),
          txt({ name: 'E1', text: 'Head of Product Design · Forma Systems', x: 90, y: 730, width: 640, height: 40, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 24, fontWeight: 700, color: '#09090b' }),
          txt({ name: 'E1D', text: '2022 — Present', x: 90, y: 772, width: 640, height: 30, fontFamily: '"Share Tech Mono", monospace', fontSize: 17, fontWeight: 400, color: '#71717a' }),
          txt({ name: 'E1B', text: '• Directed a 28-person multidisciplinary design & prototyping org.\n• Reduced component duplication by 64% across 4 core web apps.\n• Shipped multi-format vector & PDF document pipelines.', x: 90, y: 816, width: 640, height: 190, fontFamily: '"Inter", sans-serif', fontSize: 20, fontWeight: 400, color: '#3f3f46', lineHeight: 1.65 }),

          txt({ name: 'E2', text: 'Principal Product Designer · Northstar', x: 90, y: 1050, width: 640, height: 40, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 24, fontWeight: 700, color: '#09090b' }),
          txt({ name: 'E2D', text: '2018 — 2022', x: 90, y: 1092, width: 640, height: 30, fontFamily: '"Share Tech Mono", monospace', fontSize: 17, fontWeight: 400, color: '#71717a' }),
          txt({ name: 'E2B', text: '• Architected responsive typography & layout token standards.\n• Led user research across 140 enterprise creative teams.', x: 90, y: 1136, width: 640, height: 150, fontFamily: '"Inter", sans-serif', fontSize: 20, fontWeight: 400, color: '#3f3f46', lineHeight: 1.65 }),

          // Right column
          shp({ name: 'Right Box', shapeType: 'rounded_rect', x: 790, y: 370, width: 360, height: 1280, fill: '#f4f4f5', strokeColor: '#e4e4e7', strokeWidth: 2, borderRadius: 20 }),
          txt({ name: 'Core H', text: 'CORE CAPABILITIES', x: 826, y: 416, width: 290, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 700, color: '#09090b', letterSpacing: 2 }),
          txt({ name: 'Core B', text: 'Design Systems\nProduct Strategy\nEditorial Typography\nCanvas / SVG Engines\nDesign Ops & Tooling\nCross-Functional Leadership', x: 826, y: 470, width: 290, height: 340, fontFamily: '"Inter", sans-serif', fontSize: 20, fontWeight: 500, color: '#27272a', lineHeight: 2.0 }),

          txt({ name: 'Edu H', text: 'EDUCATION', x: 826, y: 860, width: 290, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 700, color: '#09090b', letterSpacing: 2 }),
          txt({ name: 'Edu B', text: 'M.Des Interaction Design\nCalifornia College of the Arts\n\nB.S. Computer Science\nUC Berkeley', x: 826, y: 916, width: 290, height: 260, fontFamily: '"Inter", sans-serif', fontSize: 19, fontWeight: 500, color: '#27272a', lineHeight: 1.7 }),

          txt({ name: 'Awards H', text: 'RECOGNITION', x: 826, y: 1240, width: 290, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 700, color: '#09090b', letterSpacing: 2 }),
          txt({ name: 'Awards B', text: 'Red Dot Best of Best (2024)\nFastCo Innovation Finalist', x: 826, y: 1296, width: 290, height: 150, fontFamily: '"Inter", sans-serif', fontSize: 19, fontWeight: 500, color: '#27272a', lineHeight: 1.7 }),
        ],
      },
    ],
  };
}

function buildMinimalistCreativeResume(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Minimalist Creative Resume',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Page 1',
        background: { type: 'solid', color: '#ffffff' },
        elements: [
          txt({ name: 'Name', text: 'Lina Mansour', x: 100, y: 100, width: 800, height: 110, fontFamily: '"Playfair Display", serif', fontSize: 84, fontWeight: 700, color: '#09090b' }),
          txt({ name: 'Subtitle', text: 'Art Director · Visual Identity & Editorial Systems', x: 100, y: 215, width: 820, height: 44, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 25, fontWeight: 500, color: '#52525b' }),
          shp({ name: 'Badge', shapeType: 'circle', x: 1000, y: 105, width: 130, height: 130, fill: '#09090b' }),
          txt({ name: 'Monogram', text: 'LM', x: 1000, y: 138, width: 130, height: 64, fontFamily: '"Playfair Display", serif', fontSize: 48, fontWeight: 700, color: '#ffffff', align: 'center' }),
          shp({ name: 'TopRule', shapeType: 'line', x: 100, y: 300, width: 1040, height: 2, fill: '#09090b' }),
          txt({ name: 'Manifesto', text: 'Crafting timeless visual worlds across print, digital exhibitions, and interactive brand toolkits.', x: 100, y: 350, width: 1040, height: 120, fontFamily: '"Playfair Display", serif', fontSize: 38, fontWeight: 600, italic: true, color: '#18181b', lineHeight: 1.4 }),
          txt({ name: 'Sec1', text: 'SELECTED EXPERIENCE', x: 100, y: 540, width: 400, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 700, color: '#71717a', letterSpacing: 2 }),
          txt({ name: 'Role1', text: 'Senior Art Director — Atelier Noir (2023–2026)', x: 100, y: 600, width: 1040, height: 44, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 26, fontWeight: 700, color: '#09090b' }),
          txt({ name: 'Role1B', text: 'Led brand architecture, custom Arabic-Latin display pairings, and exhibition catalogs for cultural institutions.', x: 100, y: 654, width: 1040, height: 90, fontFamily: '"Inter", sans-serif', fontSize: 21, fontWeight: 400, color: '#3f3f46', lineHeight: 1.6 }),
          txt({ name: 'Role2', text: 'Brand Designer — Studio Kinetix (2020–2023)', x: 100, y: 790, width: 1040, height: 44, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 26, fontWeight: 700, color: '#09090b' }),
          txt({ name: 'Role2B', text: 'Designed launch campaigns, album artworks, and modular social templates across 18 international releases.', x: 100, y: 844, width: 1040, height: 90, fontFamily: '"Inter", sans-serif', fontSize: 21, fontWeight: 400, color: '#3f3f46', lineHeight: 1.6 }),
          shp({ name: 'MidRule', shapeType: 'line', x: 100, y: 990, width: 1040, height: 2, fill: '#e4e4e7' }),
          txt({ name: 'Sec2', text: 'EXPERTISE & TOOLING', x: 100, y: 1040, width: 400, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 700, color: '#71717a', letterSpacing: 2 }),
          txt({ name: 'Tools', text: 'Editorial Direction  ·  Brand Identity  ·  Bilingual Typography  ·  Print & Packaging  ·  Motion Storyboards', x: 100, y: 1098, width: 1040, height: 90, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 24, fontWeight: 600, color: '#18181b', lineHeight: 1.6 }),
          txt({ name: 'Footer', text: 'lina@atelier.design   ·   behance.net/linamansour   ·   Casablanca / Paris', x: 100, y: 1620, width: 1040, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 19, fontWeight: 400, color: '#52525b', align: 'center' }),
        ],
      },
    ],
  };
}

function buildYoutubeThumbnail(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'YouTube Thumbnail Bold',
    presetKind: 'youtube',
    width: 1280,
    height: 720,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Thumbnail 1',
        background: { type: 'gradient', gradient: 'linear-gradient(135deg, #09090b 0%, #18181b 50%, #27272a 100%)' },
        elements: [
          shp({ name: 'Diagonal Block', shapeType: 'rect', x: 740, y: -80, width: 640, height: 900, rotation: 8, fill: '#ffffff' }),
          shp({ name: 'Badge', shapeType: 'pill', x: 76, y: 96, width: 260, height: 58, fill: '#ffffff' }),
          txt({ name: 'Badge Txt', text: 'NEW STUDIO 2026', x: 76, y: 110, width: 260, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 20, fontWeight: 700, color: '#09090b', align: 'center', letterSpacing: 1 }),
          txt({ name: 'Main Hook', text: 'DESIGN\nWITHOUT\nLIMITS.', x: 76, y: 190, width: 620, height: 370, fontFamily: '"Bebas Neue", sans-serif', fontSize: 128, fontWeight: 800, color: '#ffffff', lineHeight: 0.96, shadow: { enabled: true, color: 'rgba(0,0,0,0.65)', blur: 18, offsetX: 0, offsetY: 8 } }),
          txt({ name: 'Bottom Sub', text: 'FULL BREAKDOWN + FREE TEMPLATES', x: 76, y: 600, width: 600, height: 48, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 24, fontWeight: 700, color: '#d4d4d8' }),
          ico({ name: 'Play Badge', iconName: 'play', x: 950, y: 260, width: 180, height: 180, color: '#09090b', strokeWidth: 2 }),
        ],
      },
    ],
  };
}

function buildInstagramSquare(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Instagram Editorial Square',
    presetKind: 'instagram',
    width: 1080,
    height: 1080,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Post 1',
        background: { type: 'solid', color: '#09090b' },
        elements: [
          shp({ name: 'Border Frame', shapeType: 'rounded_rect', x: 56, y: 56, width: 968, height: 968, fill: 'transparent', strokeColor: '#27272a', strokeWidth: 2, borderRadius: 28 }),
          txt({ name: 'Kicker', text: '01 · EDITORIAL NOTE', x: 110, y: 120, width: 860, height: 40, fontFamily: '"Share Tech Mono", monospace', fontSize: 22, fontWeight: 500, color: '#a1a1aa', letterSpacing: 3 }),
          txt({ name: 'Quote', text: 'البساطة ليست غياب التفاصيل، بل حضور ما يستحق أن يُرى.', x: 110, y: 340, width: 860, height: 320, fontFamily: '"Amiri", serif', fontSize: 64, fontWeight: 700, color: '#ffffff', align: 'right', dir: 'rtl', lineHeight: 1.45 }),
          shp({ name: 'Line', shapeType: 'line', x: 110, y: 790, width: 860, height: 2, fill: '#27272a' }),
          txt({ name: 'Author', text: '@NL.STUDIO · CASABLANCA', x: 110, y: 850, width: 640, height: 44, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 24, fontWeight: 600, color: '#e4e4e7', letterSpacing: 2 }),
          ico({ name: 'Spark', iconName: 'spark', x: 900, y: 842, width: 56, height: 56, color: '#ffffff' }),
        ],
      },
    ],
  };
}

function buildStoryReels(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Story / Reels Cover',
    presetKind: 'story',
    width: 1080,
    height: 1920,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Story 1',
        background: { type: 'gradient', gradient: 'linear-gradient(180deg, #09090b 0%, #18181b 50%, #09090b 100%)' },
        elements: [
          shp({ name: 'Orb Ring', shapeType: 'circle', x: 240, y: 520, width: 600, height: 600, fill: '#18181b', strokeColor: '#ffffff', strokeWidth: 3 }),
          ico({ name: 'Sound', iconName: 'disc', x: 420, y: 700, width: 240, height: 240, color: '#ffffff', strokeWidth: 1.2 }),
          txt({ name: 'Top Tag', text: 'NEW DROP · OUT NOW', x: 140, y: 220, width: 800, height: 48, fontFamily: '"Share Tech Mono", monospace', fontSize: 28, fontWeight: 600, color: '#a1a1aa', align: 'center', letterSpacing: 4 }),
          txt({ name: 'Headline', text: 'MIDNIGHT\nEDITION', x: 100, y: 1210, width: 880, height: 260, fontFamily: '"Bebas Neue", sans-serif', fontSize: 132, fontWeight: 800, color: '#ffffff', align: 'center', lineHeight: 0.95 }),
          shp({ name: 'CTA Pill', shapeType: 'pill', x: 320, y: 1560, width: 440, height: 84, fill: '#ffffff' }),
          txt({ name: 'CTA Txt', text: 'SWIPE UP TO EXPLORE', x: 320, y: 1584, width: 440, height: 40, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 22, fontWeight: 800, color: '#09090b', align: 'center', letterSpacing: 1 }),
        ],
      },
    ],
  };
}

function buildAlbumCover(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Album Cover Noir',
    presetKind: 'album',
    width: 1080,
    height: 1080,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Cover',
        background: { type: 'solid', color: '#09090b' },
        elements: [
          shp({ name: 'Outer Square', shapeType: 'rect', x: 140, y: 140, width: 800, height: 800, fill: '#18181b', strokeColor: '#ffffff', strokeWidth: 2 }),
          shp({ name: 'Vinyl Ring', shapeType: 'circle', x: 290, y: 260, width: 500, height: 500, fill: '#09090b', strokeColor: '#52525b', strokeWidth: 2 }),
          shp({ name: 'Center Label', shapeType: 'circle', x: 470, y: 440, width: 140, height: 140, fill: '#ffffff' }),
          txt({ name: 'Artist', text: 'NL · NORDINE GB', x: 140, y: 66, width: 800, height: 44, fontFamily: '"Share Tech Mono", monospace', fontSize: 24, fontWeight: 600, color: '#a1a1aa', align: 'center', letterSpacing: 5 }),
          txt({ name: 'Album Title', text: 'ECHOES IN MONOCHROME', x: 140, y: 830, width: 800, height: 64, fontFamily: '"Plus Jakarta Sans", sans-serif', fontSize: 42, fontWeight: 800, color: '#ffffff', align: 'center', letterSpacing: 3 }),
          txt({ name: 'Side Note', text: 'SIDE A · 2026', x: 140, y: 970, width: 800, height: 36, fontFamily: '"Share Tech Mono", monospace', fontSize: 18, fontWeight: 400, color: '#71717a', align: 'center', letterSpacing: 3 }),
        ],
      },
    ],
  };
}

function buildStickerCanvas(): DesignProject {
  return {
    id: createDesignId('proj'),
    title: 'Die-Cut Sticker Pack',
    presetKind: 'sticker',
    width: 1024,
    height: 1024,
    updatedAt: Date.now(),
    pages: [
      {
        id: createDesignId('page'),
        name: 'Sticker 1',
        background: { type: 'transparent' },
        elements: [
          shp({
            name: 'Die-Cut Backing',
            shapeType: 'pill',
            x: 112,
            y: 282,
            width: 800,
            height: 420,
            rotation: -5,
            fill: '#09090b',
            strokeColor: '#ffffff',
            strokeWidth: 26,
            shadow: { enabled: true, color: 'rgba(0,0,0,0.45)', blur: 28, offsetX: 0, offsetY: 16 },
          }),
          ico({
            name: 'Sticker Icon',
            iconName: 'spark',
            x: 184,
            y: 382,
            width: 120,
            height: 120,
            rotation: -5,
            color: '#ffffff',
            strokeWidth: 2.2,
          }),
          txt({
            name: 'Sticker Title',
            text: 'ORIGINAL\nCRAFT',
            x: 310,
            y: 344,
            width: 530,
            height: 220,
            rotation: -5,
            fontFamily: '"Bebas Neue", "Bangers", sans-serif',
            fontSize: 104,
            fontWeight: 800,
            color: '#ffffff',
            align: 'center',
            lineHeight: 0.98,
            letterSpacing: 4,
          }),
          txt({
            name: 'Sticker Tag',
            text: 'TRANSPARENT PNG READY',
            x: 240,
            y: 576,
            width: 560,
            height: 44,
            rotation: -5,
            fontFamily: '"Share Tech Mono", monospace',
            fontSize: 22,
            fontWeight: 600,
            color: '#d4d4d8',
            align: 'center',
            letterSpacing: 2,
          }),
        ],
      },
    ],
  };
}

export const DESIGN_TEMPLATES: DesignTemplateMeta[] = [
  {
    id: 'tpl-pitch-deck',
    category: 'presentation',
    categoryLabel: 'Presentations',
    title: 'Business Pitch Deck',
    subtitle: '5 slides · 1920×1080',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    pageCount: 5,
    previewBg: '#09090b',
    previewAccent: '#ffffff',
    build: buildBusinessPitchDeck,
  },
  {
    id: 'tpl-minimal-dark-deck',
    category: 'presentation',
    categoryLabel: 'Presentations',
    title: 'Minimalist Dark Deck',
    subtitle: '4 slides · Editorial',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    pageCount: 4,
    previewBg: '#18181b',
    previewAccent: '#e4e4e7',
    build: buildMinimalistDarkDeck,
  },
  {
    id: 'tpl-edu-arabic-deck',
    category: 'presentation',
    categoryLabel: 'Presentations',
    title: 'عرض تعليمي عربي',
    subtitle: '4 شرائح · RTL 16:9',
    presetKind: 'presentation',
    width: 1920,
    height: 1080,
    pageCount: 4,
    previewBg: '#18181b',
    previewAccent: '#fafafa',
    build: buildEducationalSlides,
  },
  {
    id: 'tpl-arabic-rtl-cv',
    category: 'cv',
    categoryLabel: 'CV & Resume',
    title: 'سيرة ذاتية عربية RTL',
    subtitle: 'A4 · عمودان احترافيان',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    pageCount: 1,
    previewBg: '#ffffff',
    previewAccent: '#09090b',
    build: buildArabicRtlCv,
  },
  {
    id: 'tpl-executive-cv',
    category: 'cv',
    categoryLabel: 'CV & Resume',
    title: 'Executive Two-Column CV',
    subtitle: 'A4 · 1240×1754',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    pageCount: 1,
    previewBg: '#fafaf9',
    previewAccent: '#09090b',
    build: buildExecutiveTwoColumnCv,
  },
  {
    id: 'tpl-creative-resume',
    category: 'cv',
    categoryLabel: 'CV & Resume',
    title: 'Minimalist Creative Resume',
    subtitle: 'A4 · Editorial Serif',
    presetKind: 'cv',
    width: 1240,
    height: 1754,
    pageCount: 1,
    previewBg: '#ffffff',
    previewAccent: '#18181b',
    build: buildMinimalistCreativeResume,
  },
  {
    id: 'tpl-youtube-thumb',
    category: 'social',
    categoryLabel: 'Social & Covers',
    title: 'YouTube Thumbnail',
    subtitle: '1280×720 · High Contrast',
    presetKind: 'youtube',
    width: 1280,
    height: 720,
    pageCount: 1,
    previewBg: '#09090b',
    previewAccent: '#ffffff',
    build: buildYoutubeThumbnail,
  },
  {
    id: 'tpl-instagram-square',
    category: 'social',
    categoryLabel: 'Social & Covers',
    title: 'Instagram Post',
    subtitle: '1080×1080 · Arabic Quote',
    presetKind: 'instagram',
    width: 1080,
    height: 1080,
    pageCount: 1,
    previewBg: '#09090b',
    previewAccent: '#d4d4d8',
    build: buildInstagramSquare,
  },
  {
    id: 'tpl-story-reels',
    category: 'social',
    categoryLabel: 'Social & Covers',
    title: 'Story / Reels Cover',
    subtitle: '1080×1920 · 9:16',
    presetKind: 'story',
    width: 1080,
    height: 1920,
    pageCount: 1,
    previewBg: '#18181b',
    previewAccent: '#ffffff',
    build: buildStoryReels,
  },
  {
    id: 'tpl-album-cover',
    category: 'social',
    categoryLabel: 'Social & Covers',
    title: 'Album Cover Noir',
    subtitle: '1080×1080 · Vinyl Art',
    presetKind: 'album',
    width: 1080,
    height: 1080,
    pageCount: 1,
    previewBg: '#09090b',
    previewAccent: '#ffffff',
    build: buildAlbumCover,
  },
  {
    id: 'tpl-sticker-pack',
    category: 'sticker',
    categoryLabel: 'Stickers',
    title: 'Die-Cut Sticker',
    subtitle: '1024×1024 · Transparent',
    presetKind: 'sticker',
    width: 1024,
    height: 1024,
    pageCount: 1,
    previewBg: 'transparent',
    previewAccent: '#ffffff',
    build: buildStickerCanvas,
  },
];
