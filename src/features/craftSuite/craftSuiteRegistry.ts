/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Single Source of Truth Registry for the NL Craft Suite (11 Full-Screen WASM Labs).
 * Drives Router, Solar Launcher, Mobile Wheel, Dynamic Island, AI Agent, Voice Call,
 * Admin Command Center, Page Backgrounds, and SEO metadata from one maintainable file.
 */

export type CraftSuitePageId =
  | 'videoLab'
  | 'audioLab'
  | 'designLab'
  | 'motionLab'
  | 'vectorLab'
  | 'pdfLab'
  | 'deckLab'
  | 'sheetLab'
  | 'wordLab'
  | 'cadLab'
  | 'threeDLab';

export type CraftSuiteSlug =
  | 'video-lab'
  | 'audio-lab'
  | 'design-lab'
  | 'motion-lab'
  | 'vector-lab'
  | 'pdf-lab'
  | 'deck-lab'
  | 'sheet-lab'
  | 'word-lab'
  | 'cad-lab'
  | '3d-lab';

export type CraftEngineSlug =
  | 'filmcraft'
  | 'soundcraft'
  | 'figcraft'
  | 'effectcraft'
  | 'vectorcraft'
  | 'pdfcraft'
  | 'deckcraft'
  | 'gridcraft'
  | 'wordcraft'
  | 'cadcraft'
  | 'texturecraft';

export type CraftSuiteOpenHandler =
  | 'openVideoLab'
  | 'openAudioLab'
  | 'openDesignLab'
  | 'openMotionLab'
  | 'openVectorLab'
  | 'openPdfLab'
  | 'openDeckLab'
  | 'openSheetLab'
  | 'openWordLab'
  | 'openCadLab'
  | 'openThreeDLab';

export type CraftSuiteWedgeId =
  | 'browser-tools'
  | 'listen'
  | 'art'
  | 'read';

export interface CraftSuiteAppSpec {
  readonly pageId: CraftSuitePageId;
  readonly slug: CraftSuiteSlug;
  readonly orbId: CraftSuiteSlug;
  readonly route: `/${CraftSuiteSlug}`;
  readonly label: string;
  readonly labelAr: string;
  readonly subtitle: string;
  readonly subtitleAr: string;
  readonly craftSlug: CraftEngineSlug;
  readonly craftRepo: `storytold/${CraftEngineSlug}`;
  readonly defaultTag: string;
  readonly icon: string;
  readonly accentHex: string;
  readonly primaryWedge: 'browser-tools';
  readonly tethers: readonly CraftSuiteWedgeId[];
  readonly legacyRoutes: readonly string[];
  readonly openHandler: CraftSuiteOpenHandler;
  readonly aliases: readonly string[];
  readonly seoTitle: string;
  readonly seoDescription: string;
  readonly approxSizeMb: number;
}

export const CRAFT_SUITE_APPS: readonly CraftSuiteAppSpec[] = [
  {
    pageId: 'videoLab',
    slug: 'video-lab',
    orbId: 'video-lab',
    route: '/video-lab',
    label: 'VideoLab',
    labelAr: 'ستوديو الفيديو',
    subtitle: 'WASM Video Editor',
    subtitleAr: 'مونتاج فيديو بالمتصفح',
    craftSlug: 'filmcraft',
    craftRepo: 'storytold/filmcraft',
    defaultTag: 'v0.21.1',
    icon: 'film',
    accentHex: '#f97316',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    legacyRoutes: ['/vid-edit'],
    openHandler: 'openVideoLab',
    aliases: [
      'video-lab',
      'videolab',
      'video lab',
      'filmcraft',
      'vid-edit',
      'videdit',
      'video editor',
      'premiere',
      'مونتاج',
      'فيديو',
      'ستوديو الفيديو',
      'تعديل الفيديو',
    ],
    seoTitle: 'ستوديو مونتاج الفيديو في المتصفح مجاناً | VideoLab (FilmCraft WASM) — NL',
    seoDescription:
      'محرر ومونتاج فيديو احترافي كامل الشاشة داخل المتصفح بمحرك FilmCraft WebAssembly وWebGPU مع مسارات متعددة وتأثيرات وتصدير سريع مجاناً في NL VideoLab.',
    approxSizeMb: 18,
  },
  {
    pageId: 'audioLab',
    slug: 'audio-lab',
    orbId: 'audio-lab',
    route: '/audio-lab',
    label: 'AudioLab',
    labelAr: 'ستوديو الصوت',
    subtitle: 'WASM Audio DAW',
    subtitleAr: 'هندسة ومكساج الصوت',
    craftSlug: 'soundcraft',
    craftRepo: 'storytold/soundcraft',
    defaultTag: 'v0.21.0',
    icon: 'sliders-horizontal',
    accentHex: '#84cc16',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'listen'],
    legacyRoutes: ['/audio-edit'],
    openHandler: 'openAudioLab',
    aliases: [
      'audio-lab',
      'audiolab',
      'audio lab',
      'soundcraft',
      'audio-edit',
      'audioedit',
      'audio editor',
      'daw',
      'audacity',
      'صوت',
      'ستوديو الصوت',
      'هندسة صوتية',
      'تعديل الصوت',
    ],
    seoTitle: 'ستوديو هندسة وتعديل الصوت في المتصفح مجاناً | AudioLab (SoundCraft WASM) — NL',
    seoDescription:
      'استوديو تعديل وهندسة الصوت والمكساج متعدد المسارات داخل المتصفح بمحرك SoundCraft WebAssembly مجاناً بدون تثبيت برامج في NL AudioLab.',
    approxSizeMb: 16,
  },
  {
    pageId: 'designLab',
    slug: 'design-lab',
    orbId: 'design-lab',
    route: '/design-lab',
    label: 'DesignLab',
    labelAr: 'ستوديو التصميم',
    subtitle: 'UI & Layout Studio',
    subtitleAr: 'تصميم واجهات ومخططات',
    craftSlug: 'figcraft',
    craftRepo: 'storytold/figcraft',
    defaultTag: 'v0.20.0',
    icon: 'pen-tool',
    accentHex: '#a855f7',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'art'],
    legacyRoutes: ['/design'],
    openHandler: 'openDesignLab',
    aliases: [
      'design-lab',
      'designlab',
      'design lab',
      'figcraft',
      'figma',
      'design',
      'canva',
      'ui design',
      'تصميم',
      'ستوديو التصميم',
      'فيجما',
      'تصميم واجهات',
    ],
    seoTitle: 'ستوديو التصميم وتخطيط الواجهات في المتصفح مجاناً | DesignLab (FigCraft WASM) — NL',
    seoDescription:
      'محرر تصميم واجهات ومشاريع جرافيك احترافي داخل المتصفح بمحرك FigCraft WebAssembly وWebGPU ببديل مفتوح المصدر لـ Figma في NL DesignLab.',
    approxSizeMb: 17,
  },
  {
    pageId: 'motionLab',
    slug: 'motion-lab',
    orbId: 'motion-lab',
    route: '/motion-lab',
    label: 'MotionLab',
    labelAr: 'ستوديو الموشن',
    subtitle: 'Motion & Compositing',
    subtitleAr: 'تحريك ومؤثرات بصرية',
    craftSlug: 'effectcraft',
    craftRepo: 'storytold/effectcraft',
    defaultTag: 'v0.26.0',
    icon: 'sparkles',
    accentHex: '#ec4899',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    legacyRoutes: [],
    openHandler: 'openMotionLab',
    aliases: [
      'motion-lab',
      'motionlab',
      'motion lab',
      'effectcraft',
      'after effects',
      'motion graphics',
      'compositing',
      'vfx',
      'موشن',
      'موشن جرافيك',
      'ستوديو الموشن',
      'مؤثرات بصرية',
    ],
    seoTitle: 'ستوديو الموشن جرافيك والمؤثرات البصرية مجاناً | MotionLab (EffectCraft WASM) — NL',
    seoDescription:
      'محرر موشن جرافيك وتركيب بصري بطبقات وإطارات مفتاحية داخل المتصفح بمحرك EffectCraft WebAssembly وWebGPU مجاناً في NL MotionLab.',
    approxSizeMb: 19,
  },
  {
    pageId: 'vectorLab',
    slug: 'vector-lab',
    orbId: 'vector-lab',
    route: '/vector-lab',
    label: 'VectorLab',
    labelAr: 'ستوديو الفيكتور',
    subtitle: 'Vector Illustration',
    subtitleAr: 'رسم متجهي وشعارات',
    craftSlug: 'vectorcraft',
    craftRepo: 'storytold/vectorcraft',
    defaultTag: 'v0.25.3',
    icon: 'compass',
    accentHex: '#f59e0b',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'art'],
    legacyRoutes: [],
    openHandler: 'openVectorLab',
    aliases: [
      'vector-lab',
      'vectorlab',
      'vector lab',
      'vectorcraft',
      'illustrator',
      'svg editor',
      'vector',
      'فيكتور',
      'ستوديو الفيكتور',
      'رسم متجهي',
      'اليستريتور',
    ],
    seoTitle: 'ستوديو الرسم المتجهي وتصميم الشعارات مجاناً | VectorLab (VectorCraft WASM) — NL',
    seoDescription:
      'محرر رسوميات متجهية وشعارات SVG بمنحنيات بيزيه الدقيقة داخل المتصفح بمحرك VectorCraft WebAssembly مجاناً بدون اشتراك في NL VectorLab.',
    approxSizeMb: 17,
  },
  {
    pageId: 'pdfLab',
    slug: 'pdf-lab',
    orbId: 'pdf-lab',
    route: '/pdf-lab',
    label: 'PdfLab',
    labelAr: 'ستوديو PDF',
    subtitle: 'PDF Editor & Annotator',
    subtitleAr: 'تحرير وتوقيع ملفات PDF',
    craftSlug: 'pdfcraft',
    craftRepo: 'storytold/pdfcraft',
    defaultTag: 'v0.23.2',
    icon: 'file-text',
    accentHex: '#ef4444',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'read'],
    legacyRoutes: [],
    openHandler: 'openPdfLab',
    aliases: [
      'pdf-lab',
      'pdflab',
      'pdf lab',
      'pdfcraft',
      'pdf',
      'pdf editor',
      'acrobat',
      'بي دي اف',
      'ستوديو PDF',
      'تعديل pdf',
    ],
    seoTitle: 'محرر ملفات PDF الاحترافي في المتصفح مجاناً | PdfLab (PdfCraft WASM) — NL',
    seoDescription:
      'افتح وحرّر ووقّع ورتّب صفحات ملفات PDF مباشرة داخل متصفحك بخصوصية كاملة ومحرك PdfCraft WebAssembly مجاناً في NL PdfLab.',
    approxSizeMb: 16,
  },
  {
    pageId: 'deckLab',
    slug: 'deck-lab',
    orbId: 'deck-lab',
    route: '/deck-lab',
    label: 'DeckLab',
    labelAr: 'ستوديو العروض',
    subtitle: 'Slide Deck Studio',
    subtitleAr: 'تصميم العروض التقديمية',
    craftSlug: 'deckcraft',
    craftRepo: 'storytold/deckcraft',
    defaultTag: 'v0.20.0',
    icon: 'presentation',
    accentHex: '#f43f5e',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    legacyRoutes: [],
    openHandler: 'openDeckLab',
    aliases: [
      'deck-lab',
      'decklab',
      'deck lab',
      'deckcraft',
      'slides',
      'powerpoint',
      'keynote',
      'presentation',
      'عروض',
      'عروض تقديمية',
      'ستوديو العروض',
      'باوربوينت',
    ],
    seoTitle: 'ستوديو العروض التقديمية والشرائح مجاناً | DeckLab (DeckCraft WASM) — NL',
    seoDescription:
      'صمّم وقدّم شرائح وعروضاً تقديمية احترافية مباشرة في المتصفح بمحرك DeckCraft WebAssembly مجاناً بدون حساب أو تحميل في NL DeckLab.',
    approxSizeMb: 15,
  },
  {
    pageId: 'sheetLab',
    slug: 'sheet-lab',
    orbId: 'sheet-lab',
    route: '/sheet-lab',
    label: 'SheetLab',
    labelAr: 'ستوديو الجداول',
    subtitle: 'Spreadsheet Engine',
    subtitleAr: 'جداول بيانات ومعادلات',
    craftSlug: 'gridcraft',
    craftRepo: 'storytold/gridcraft',
    defaultTag: 'v0.20.0',
    icon: 'table-2',
    accentHex: '#10b981',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    legacyRoutes: [],
    openHandler: 'openSheetLab',
    aliases: [
      'sheet-lab',
      'sheetlab',
      'sheet lab',
      'gridcraft',
      'excel',
      'spreadsheet',
      'sheets',
      'جداول',
      'اكسل',
      'جداول بيانات',
      'ستوديو الجداول',
    ],
    seoTitle: 'ستوديو الجداول والبيانات الحسابية مجاناً | SheetLab (GridCraft WASM) — NL',
    seoDescription:
      'محرر جداول بيانات ومعادلات ورسوم بيانية فائق السرعة في المتصفح بمحرك GridCraft WebAssembly كبديل مفتوح لـ Excel في NL SheetLab.',
    approxSizeMb: 15,
  },
  {
    pageId: 'wordLab',
    slug: 'word-lab',
    orbId: 'word-lab',
    route: '/word-lab',
    label: 'WordLab',
    labelAr: 'ستوديو المستندات',
    subtitle: 'Document Processor',
    subtitleAr: 'تحرير وتنسيق المستندات',
    craftSlug: 'wordcraft',
    craftRepo: 'storytold/wordcraft',
    defaultTag: 'v0.21.0',
    icon: 'file-type',
    accentHex: '#3b82f6',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'read'],
    legacyRoutes: [],
    openHandler: 'openWordLab',
    aliases: [
      'word-lab',
      'wordlab',
      'word lab',
      'wordcraft',
      'word',
      'docs',
      'document editor',
      'مستندات',
      'وورد',
      'محرر نصوص',
      'ستوديو المستندات',
    ],
    seoTitle: 'ستوديو تحرير المستندات والنصوص مجاناً | WordLab (WordCraft WASM) — NL',
    seoDescription:
      'معالج مستندات وتقارير احترافي كامل الشاشة داخل المتصفح بمحرك WordCraft WebAssembly مع تنسيق وتصدير محلي مجاناً في NL WordLab.',
    approxSizeMb: 15,
  },
  {
    pageId: 'cadLab',
    slug: 'cad-lab',
    orbId: 'cad-lab',
    route: '/cad-lab',
    label: 'CadLab',
    labelAr: 'ستوديو الهندسة',
    subtitle: 'Precision 2D/3D CAD',
    subtitleAr: 'رسم هندسي ومخططات CAD',
    craftSlug: 'cadcraft',
    craftRepo: 'storytold/cadcraft',
    defaultTag: 'v0.21.0',
    icon: 'ruler',
    accentHex: '#06b6d4',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools'],
    legacyRoutes: [],
    openHandler: 'openCadLab',
    aliases: [
      'cad-lab',
      'cadlab',
      'cad lab',
      'cadcraft',
      'autocad',
      'cad',
      'blueprint',
      'هندسة',
      'اوتوكاد',
      'رسم هندسي',
      'ستوديو الهندسة',
    ],
    seoTitle: 'ستوديو الرسم الهندسي ومخططات CAD مجاناً | CadLab (CadCraft WASM) — NL',
    seoDescription:
      'بيئة رسم وتصميم هندسي دقيق داخل المتصفح بمحرك CadCraft WebAssembly وWebGPU للمخططات والأبعاد الهندسية مجاناً في NL CadLab.',
    approxSizeMb: 17,
  },
  {
    pageId: 'threeDLab',
    slug: '3d-lab',
    orbId: '3d-lab',
    route: '/3d-lab',
    label: '3DLab',
    labelAr: 'ستوديو 3D',
    subtitle: '3D Materials & Textures',
    subtitleAr: 'خامات ومجسمات ثلاثية الأبعاد',
    craftSlug: 'texturecraft',
    craftRepo: 'storytold/texturecraft',
    defaultTag: 'v0.7.3',
    icon: 'box',
    accentHex: '#6366f1',
    primaryWedge: 'browser-tools',
    tethers: ['browser-tools', 'art'],
    legacyRoutes: [],
    openHandler: 'openThreeDLab',
    aliases: [
      '3d-lab',
      '3dlab',
      '3d lab',
      'three-d-lab',
      'texturecraft',
      '3d',
      'texture',
      'pbr',
      'substance',
      'ثري دي',
      'ثلاثي الأبعاد',
      'خامات',
      'ستوديو 3D',
    ],
    seoTitle: 'ستوديو الخامات والتصميم ثلاثي الأبعاد مجاناً | 3DLab (TextureCraft WASM) — NL',
    seoDescription:
      'صمّم الخامات الإجرائية PBR والمواد ثلاثية الأبعاد مباشرة داخل المتصفح بمحرك TextureCraft WebAssembly وWebGPU مجاناً في NL 3DLab.',
    approxSizeMb: 16,
  },
] as const;

export const CRAFT_APP_BY_PAGE_ID: Readonly<Record<CraftSuitePageId, CraftSuiteAppSpec>> =
  CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.pageId] = app;
      return acc;
    },
    {} as Record<CraftSuitePageId, CraftSuiteAppSpec>,
  );

export const CRAFT_APP_BY_SLUG: Readonly<Record<CraftSuiteSlug, CraftSuiteAppSpec>> =
  CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.slug] = app;
      return acc;
    },
    {} as Record<CraftSuiteSlug, CraftSuiteAppSpec>,
  );

export const CRAFT_APP_BY_CRAFT_SLUG: Readonly<Record<CraftEngineSlug, CraftSuiteAppSpec>> =
  CRAFT_SUITE_APPS.reduce(
    (acc, app) => {
      acc[app.craftSlug] = app;
      return acc;
    },
    {} as Record<CraftEngineSlug, CraftSuiteAppSpec>,
  );

export const CRAFT_SUITE_PAGE_IDS: readonly CraftSuitePageId[] = CRAFT_SUITE_APPS.map(
  (app) => app.pageId,
);

export const CRAFT_SUITE_SLUGS: readonly CraftSuiteSlug[] = CRAFT_SUITE_APPS.map(
  (app) => app.slug,
);

export function isCraftSuitePageId(id: string | null | undefined): id is CraftSuitePageId {
  return Boolean(id && id in CRAFT_APP_BY_PAGE_ID);
}
