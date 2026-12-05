/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — 4-Language Instant Localization (Arabic RTL default, English, French, Portuguese)
 * Persisted in localStorage with zero model/provider brand names in UI.
 */

import type { BgEngineId, BgReLang, BgReStudioTheme } from './bgReTypes';

const LANG_STORAGE_KEY = 'nl_bg_re_lang';
const THEME_STORAGE_KEY = 'nl_bg_re_theme';

export interface BgReTranslations {
  dir: 'rtl' | 'ltr';
  langLabel: string;
  homeBtn: string;
  studioTitle: string;
  studioSubtitle: string;
  privacyBadge: string;
  singleMode: string;
  bulkMode: string;
  themeNoir: string;
  themeAlabaster: string;
  engineLabel: string;
  engines: Record<BgEngineId, { name: string; badge: string; desc: string }>;
  uploadTitle: string;
  uploadSubtitle: string;
  uploadBtn: string;
  trySamplePortrait: string;
  trySampleProduct: string;
  reprocessBtn: string;
  resetAllBtn: string;
  compareCurtainLabel: string;
  beforeLabel: string;
  afterLabel: string;
  viewCompare: string;
  viewComposite: string;
  viewMaskBrush: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;
  undoBtn: string;
  redoBtn: string;
  tabs: {
    background: string;
    text: string;
    effects: string;
    brush: string;
    adjust: string;
    export: string;
  };
  bg: {
    title: string;
    transparent: string;
    solid: string;
    gradient: string;
    customImage: string;
    bokeh: string;
    uploadCustomBg: string;
    bokehIntensity: string;
    bokehHint: string;
    customColor: string;
    colors: {
      white: string;
      studioGray: string;
      noirBlack: string;
      royalBlue: string;
      emerald: string;
      crimson: string;
    };
    gradients: {
      aurora: string;
      sunset: string;
      cyberNoir: string;
      champagne: string;
      emeraldMist: string;
      velvetRose: string;
    };
  };
  text: {
    title: string;
    addLayerBtn: string;
    defaultSampleText: string;
    behindSubject: string;
    inFrontSubject: string;
    textContent: string;
    fontFamily: string;
    fontSize: string;
    textColor: string;
    strokeWidth: string;
    strokeColor: string;
    shadowBlur: string;
    rotation: string;
    opacity: string;
    dragHint: string;
    deleteLayer: string;
    emptyHint: string;
  };
  effects: {
    title: string;
    stickerBorderTitle: string;
    stickerWidth: string;
    stickerColor: string;
    dropShadowTitle: string;
    enableShadow: string;
    shadowOffsetX: string;
    shadowOffsetY: string;
    shadowBlur: string;
    shadowOpacity: string;
    shadowColor: string;
  };
  brush: {
    title: string;
    enableBrush: string;
    eraseMode: string;
    restoreMode: string;
    brushSize: string;
    resetMask: string;
    brushHint: string;
  };
  adjust: {
    title: string;
    targetSubject: string;
    targetBackground: string;
    brightness: string;
    contrast: string;
    saturation: string;
    warmth: string;
    resetAdjust: string;
    aspectTitle: string;
    aspects: {
      original: string;
      '1:1': string;
      '16:9': string;
      '9:16': string;
      id_photo: string;
    };
  };
  exportTab: {
    title: string;
    formatLabel: string;
    qualityLabel: string;
    estimatedSize: string;
    dimensionsLabel: string;
    downloadBtn: string;
    copyPngBtn: string;
    copiedNotice: string;
  };
  bulk: {
    dropTitle: string;
    dropSubtitle: string;
    selectFilesBtn: string;
    startQueueBtn: string;
    pauseQueueBtn: string;
    clearAllBtn: string;
    downloadZipBtn: string;
    watermarkLabel: string;
    watermarkPlaceholder: string;
    queueStats: string;
    statusQueued: string;
    statusProcessing: string;
    statusDone: string;
    statusError: string;
    downloadSingle: string;
    openInStudio: string;
    emptyQueueHint: string;
  };
  progress: {
    loadingModel: string;
    downloadingWeights: string;
    processingCutout: string;
    fallbackNotice: string;
    completedNotice: string;
    errorGeneric: string;
  };
}

export const BG_RE_TRANSLATIONS: Record<BgReLang, BgReTranslations> = {
  ar: {
    dir: 'rtl',
    langLabel: 'العربية',
    homeBtn: 'الرئيسية',
    studioTitle: 'BG RE — استوديو إزالة الخلفية والقص الذكي',
    studioSubtitle: 'عزل ذكي ثلاثي المحركات · طبقات احترافية · معالجة جماعية',
    privacyBadge: 'استوديو فوري عالي الدقة · معالجة سريعة',
    singleMode: 'الاستوديو الفردي (4K)',
    bulkMode: 'القص الجماعي (دفعات)',
    themeNoir: 'الوضع الليلي (#000)',
    themeAlabaster: 'وضع الاستوديو النهاري',
    engineLabel: 'محرك الذكاء الاصطناعي:',
    engines: {
      smart_local: {
        name: 'المحرك الذكي المحلي',
        badge: 'افتراضي · سريع',
        desc: 'عزل عصبي دقيق داخل المتصفح مع ذاكرة تخزين مؤقت فورية',
      },
      studio_local: {
        name: 'دقة الاستوديو المحلية',
        badge: 'حواف فائقة',
        desc: 'معالجة محلية مكثفة لتفاصيل الشعر والحواف المعقدة',
      },
      cloud_ultra: {
        name: 'السحابة الفائقة',
        badge: 'سحابي · فائق الدقة',
        desc: 'معالجة سحابية عالية الدقة لتفاصيل الشعر والحواف الدقيقة',
      },
      bria_rmbg_2: {
        name: 'Bria RMBG 2.0 (فائق الدقة)',
        badge: 'عزل الشعيرات الدقيقة',
        desc: 'محرك Bria RMBG 2.0 المتقدم لعزل الشعيرات الدقيقة والمنتجات الشفافة',
      },
      birefnet_dynamic: {
        name: 'BiRefNet Dynamic (4K)',
        badge: 'دقة استوديو ثنائية المرجع',
        desc: 'عزل ثنائي المرجع فائق الدقة للعناصر المعقدة بدقة تصل إلى 4K',
      },
    },
    uploadTitle: 'اسحب وأفلت صورتك هنا أو اختر ملفاً',
    uploadSubtitle: 'يدعم JPG و PNG و WebP و AVIF بدقة تصل إلى 4K مع عزل فوري للخلفية',
    uploadBtn: 'اختيار صورة من الجهاز',
    trySamplePortrait: 'تجربة صورة شخصية',
    trySampleProduct: 'تجربة صورة منتج',
    reprocessBtn: 'إعادة العزل بالمحرك الحالي',
    resetAllBtn: 'صورة جديدة',
    compareCurtainLabel: 'اسحب الستارة للمقارنة قبل / بعد',
    beforeLabel: 'الأصل',
    afterLabel: 'بعد العزل',
    viewCompare: 'مقارنة قبل/بعد',
    viewComposite: 'التصميم النهائي',
    viewMaskBrush: 'فرشاة القناع',
    zoomIn: 'تكبير',
    zoomOut: 'تصغير',
    zoomReset: 'ملاءمة',
    undoBtn: 'تراجع (Ctrl+Z)',
    redoBtn: 'إعادة (Ctrl+Y)',
    tabs: {
      background: 'الخلفية والبوكيه',
      text: 'النص خلف العنصر',
      effects: 'الحدود والظل',
      brush: 'الفرشاة السحرية',
      adjust: 'الألوان والأبعاد',
      export: 'التصدير الذكي',
    },
    bg: {
      title: 'استوديو الخلفية وعزل العدسة (DSLR Bokeh)',
      transparent: 'شفاف (PNG)',
      solid: 'لون موحد',
      gradient: 'تدرج لوني',
      customImage: 'صورة مخصصة',
      bokeh: 'عزل عدسة DSLR (بوكيه)',
      uploadCustomBg: 'رفع صورة خلفية مخصصة',
      bokehIntensity: 'شدة تمويه العدسة (Bokeh)',
      bokehHint: 'يُبقي العنصر الأساسي حاداً مع تمويه الخلفية الأصلية للصورة بأسلوب الكاميرات الاحترافية.',
      customColor: 'لون مخصص:',
      colors: {
        white: 'أبيض نقي',
        studioGray: 'رمادي استوديو',
        noirBlack: 'أسود نوار',
        royalBlue: 'أزرق ملكي',
        emerald: 'زمردي',
        crimson: 'قرمزي',
      },
      gradients: {
        aurora: 'شفق قطبي',
        sunset: 'غروب سينمائي',
        cyberNoir: 'نيون ليلي',
        champagne: 'ذهبي دافئ',
        emeraldMist: 'ضباب الزمرد',
        velvetRose: 'وردي مخملي',
      },
    },
    text: {
      title: 'طبقات النص (النص خلف العنصر أو أمامه)',
      addLayerBtn: 'إضافة طبقة نصية جديدة',
      defaultSampleText: 'إبداع بلا حدود',
      behindSubject: 'النص خلف العنصر',
      inFrontSubject: 'النص أمام العنصر',
      textContent: 'محتوى النص:',
      fontFamily: 'نوع الخط:',
      fontSize: 'حجم الخط',
      textColor: 'لون النص',
      strokeWidth: 'سمك الحدود',
      strokeColor: 'لون الحدود',
      shadowBlur: 'تمويه ظل النص',
      rotation: 'زاوية الدوران',
      opacity: 'الشفافية',
      dragHint: 'نصيحة: يمكنك سحب النص مباشرة على لوحة التصميم لتحريكه بدقة.',
      deleteLayer: 'حذف الطبقة',
      emptyHint: 'أضف طبقة نصية لوضع عناوين احترافية خلف الشخص أو المنتج.',
    },
    effects: {
      title: 'إطار الملصقات (Sticker) والظل الواقعي',
      stickerBorderTitle: 'حدود الملصق المفرغ (Sticker Outline)',
      stickerWidth: 'سمك الإطار حول العنصر',
      stickerColor: 'لون الإطار',
      dropShadowTitle: 'ظل الاستوديو ثلاثي الأبعاد',
      enableShadow: 'تفعيل الظل الواقعي خلف العنصر',
      shadowOffsetX: 'إزاحة أفقية (X)',
      shadowOffsetY: 'إزاحة عمودية (Y)',
      shadowBlur: 'نعومة الظل (Blur)',
      shadowOpacity: 'كثافة الظل',
      shadowColor: 'لون الظل',
    },
    brush: {
      title: 'الفرشاة السحرية لتعديل القناع يدوياً',
      enableBrush: 'تفعيل الرسم المباشر على الصورة',
      eraseMode: 'مسح من العنصر (Erase)',
      restoreMode: 'استعادة من الأصل (Restore)',
      brushSize: 'حجم الفرشاة',
      resetMask: 'استعادة القناع الذكي الأصلي',
      brushHint: 'ارسم مباشرة فوق الصورة لمسح أي زوائد أو استرجاع أجزاء دقيقة مع دعم التراجع الكامل Ctrl+Z.',
    },
    adjust: {
      title: 'تعديل الألوان المستقل والمقاسات الجاهزة',
      targetSubject: 'تعديل العنصر المعزول',
      targetBackground: 'تعديل طبقة الخلفية',
      brightness: 'السطوع',
      contrast: 'التباين',
      saturation: 'التشبع اللوني',
      warmth: 'الدفء اللوني',
      resetAdjust: 'إعادة ضبط الألوان',
      aspectTitle: 'مقاسات جاهزة بضغطة واحدة:',
      aspects: {
        original: 'المقاس الأصلي',
        '1:1': 'مربع 1:1 (1080×1080)',
        '16:9': 'يوتيوب 16:9 (1920×1080)',
        '9:16': 'ستوري / ريلز 9:16 (1080×1920)',
        id_photo: 'صورة هوية رسمية (3.5×4.5)',
      },
    },
    exportTab: {
      title: 'التصدير الذكي والمعاينة الفورية',
      formatLabel: 'صيغة الملف:',
      qualityLabel: 'جودة الضغط:',
      estimatedSize: 'الحجم التقريبي للملف:',
      dimensionsLabel: 'أبعاد التصدير:',
      downloadBtn: 'تحميل الصورة النهائية',
      copyPngBtn: 'نسخ للحافظة (PNG)',
      copiedNotice: 'تم نسخ الصورة الشفافة إلى الحافظة بنجاح',
    },
    bulk: {
      dropTitle: 'اسحب وأفلت عشرات الصور هنا للقص الجماعي (50+ صورة)',
      dropSubtitle: 'طابور معالجة ذكي يحافظ على ذاكرة المتصفح مع معاينة فورية وتحميل ملف ZIP واحد',
      selectFilesBtn: 'إضافة صور للدفعة',
      startQueueBtn: 'بدء معالجة الدفعة',
      pauseQueueBtn: 'إيقاف مؤقت',
      clearAllBtn: 'مسح القائمة',
      downloadZipBtn: 'تحميل الكل مضغوطاً (ZIP)',
      watermarkLabel: 'علامة مائية موحدة (اختياري):',
      watermarkPlaceholder: 'اكتب اسم علامتك أو اتركه فارغاً...',
      queueStats: 'تم إنجاز {done} من أصل {total} صورة',
      statusQueued: 'في الانتظار',
      statusProcessing: 'جاري العزل...',
      statusDone: 'مكتمل',
      statusError: 'خطأ',
      downloadSingle: 'تحميل',
      openInStudio: 'تحرير في الاستوديو',
      emptyQueueHint: 'لم تتم إضافة صور بعد. اختر مجموعة صور لبدء العزل الجماعي وتصديرها في ملف ZIP واحد.',
    },
    progress: {
      loadingModel: 'جاري تهيئة المحرك الذكي في المتصفح...',
      downloadingWeights: 'جاري تحميل بيانات المحرك لأول مرة',
      processingCutout: 'جاري عزل الخلفية واستخراج الحواف الدقيقة...',
      fallbackNotice: 'تم التحويل التلقائي السلس إلى المحرك الذكي المحلي لضمان إتمام العملية فوراً.',
      completedNotice: 'تم عزل الخلفية بنجاح',
      errorGeneric: 'تعذر معالجة الصورة، يرجى تجربة صورة أخرى.',
    },
  },
  en: {
    dir: 'ltr',
    langLabel: 'English',
    homeBtn: 'Home',
    studioTitle: 'BG RE — AI Background Remover & Creative Photo Studio',
    studioSubtitle: 'Triple-Engine Neural Matting · Multi-Layer Compositor · Bulk Cutout',
    privacyBadge: 'High-Precision Studio · Instant Processing',
    singleMode: 'Single Studio (4K)',
    bulkMode: 'Bulk Batch (50+)',
    themeNoir: 'Noir Black (#000)',
    themeAlabaster: 'Daylight Alabaster',
    engineLabel: 'AI Matting Engine:',
    engines: {
      smart_local: {
        name: 'Smart Local Engine',
        badge: 'Default · Fast',
        desc: 'On-device neural cutout with instant browser caching',
      },
      studio_local: {
        name: 'Studio Local Precision',
        badge: 'Fine Hair & Edges',
        desc: 'High-precision local matting for intricate contours',
      },
      cloud_ultra: {
        name: 'Ultra Cloud Engine',
        badge: 'Cloud · High Precision',
        desc: 'High-precision cloud processing for intricate edges and fine details',
      },
      bria_rmbg_2: {
        name: 'Bria RMBG 2.0 (Ultra)',
        badge: 'Fine Hair & Glass',
        desc: 'State-of-the-art alpha matting for fine hair strands and translucent edges',
      },
      birefnet_dynamic: {
        name: 'BiRefNet Dynamic (4K)',
        badge: 'Bilateral Reference',
        desc: 'High-resolution bilateral reference segmentation for complex studio subjects',
      },
    },
    uploadTitle: 'Drag & drop your image here or browse',
    uploadSubtitle: 'Supports JPG, PNG, WebP & AVIF up to 4K resolution with instant alpha matting',
    uploadBtn: 'Choose Image',
    trySamplePortrait: 'Try Sample Portrait',
    trySampleProduct: 'Try Sample Product',
    reprocessBtn: 'Re-Cut with Selected Engine',
    resetAllBtn: 'New Image',
    compareCurtainLabel: 'Drag curtain to compare Before / After',
    beforeLabel: 'Before',
    afterLabel: 'After',
    viewCompare: 'Before / After Split',
    viewComposite: 'Live Studio Canvas',
    viewMaskBrush: 'Magic Brush Canvas',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    zoomReset: 'Fit View',
    undoBtn: 'Undo (Ctrl+Z)',
    redoBtn: 'Redo (Ctrl+Y)',
    tabs: {
      background: 'Background & Bokeh',
      text: 'Text Behind Subject',
      effects: 'Sticker & Shadow',
      brush: 'Magic Brush',
      adjust: 'Color & Aspect',
      export: 'Smart Export',
    },
    bg: {
      title: 'Background Studio & DSLR Bokeh Blur',
      transparent: 'Transparent',
      solid: 'Solid Color',
      gradient: 'Mesh Gradient',
      customImage: 'Custom Image',
      bokeh: 'DSLR Portrait Bokeh',
      uploadCustomBg: 'Upload Custom Background',
      bokehIntensity: 'DSLR Bokeh Blur Intensity',
      bokehHint: 'Keeps the foreground subject razor-sharp while blurring the original photo background.',
      customColor: 'Custom Color:',
      colors: {
        white: 'Pure White',
        studioGray: 'Studio Gray',
        noirBlack: 'Noir Black',
        royalBlue: 'Royal Blue',
        emerald: 'Emerald',
        crimson: 'Crimson',
      },
      gradients: {
        aurora: 'Aurora Borealis',
        sunset: 'Golden Sunset',
        cyberNoir: 'Cyber Noir',
        champagne: 'Warm Champagne',
        emeraldMist: 'Emerald Mist',
        velvetRose: 'Velvet Rose',
      },
    },
    text: {
      title: 'Typography & Text Behind Subject',
      addLayerBtn: 'Add Text Layer',
      defaultSampleText: 'PURE STUDIO',
      behindSubject: 'Behind Subject',
      inFrontSubject: 'In Front of Subject',
      textContent: 'Text Content:',
      fontFamily: 'Font Family:',
      fontSize: 'Font Size',
      textColor: 'Text Color',
      strokeWidth: 'Outline Width',
      strokeColor: 'Outline Color',
      shadowBlur: 'Text Shadow Blur',
      rotation: 'Rotation Angle',
      opacity: 'Opacity',
      dragHint: 'Tip: Drag text directly on the studio canvas to position it anywhere.',
      deleteLayer: 'Delete Layer',
      emptyHint: 'Add a text layer to place bold headlines behind or in front of your cutout subject.',
    },
    effects: {
      title: 'Sticker Cutout Outline & Studio Drop Shadow',
      stickerBorderTitle: 'Alpha-Dilated Sticker Border',
      stickerWidth: 'Sticker Outline Width',
      stickerColor: 'Outline Color',
      dropShadowTitle: 'Directional Studio Drop Shadow',
      enableShadow: 'Enable Realistic Drop Shadow',
      shadowOffsetX: 'Horizontal Offset (X)',
      shadowOffsetY: 'Vertical Offset (Y)',
      shadowBlur: 'Shadow Softness (Blur)',
      shadowOpacity: 'Shadow Opacity',
      shadowColor: 'Shadow Color',
    },
    brush: {
      title: 'Interactive Magic Brush (Erase & Restore Mask)',
      enableBrush: 'Enable Direct Canvas Painting',
      eraseMode: 'Erase Mask',
      restoreMode: 'Restore Original',
      brushSize: 'Brush Diameter',
      resetMask: 'Reset to AI Alpha Mask',
      brushHint: 'Paint directly on the canvas to erase stray pixels or restore original regions. Full Ctrl+Z / Ctrl+Y support.',
    },
    adjust: {
      title: 'Independent Color Grading & Aspect Presets',
      targetSubject: 'Subject Cutout',
      targetBackground: 'Background Layer',
      brightness: 'Brightness',
      contrast: 'Contrast',
      saturation: 'Saturation',
      warmth: 'Color Warmth',
      resetAdjust: 'Reset Color Grading',
      aspectTitle: '1-Click Aspect Ratio Presets:',
      aspects: {
        original: 'Original Ratio',
        '1:1': 'Square 1:1 (1080×1080)',
        '16:9': 'Widescreen 16:9 (1920×1080)',
        '9:16': 'Vertical Story 9:16 (1080×1920)',
        id_photo: 'Official ID Photo (3.5×4.5)',
      },
    },
    exportTab: {
      title: 'Smart Export & Live Size Estimator',
      formatLabel: 'Export Format:',
      qualityLabel: 'Compression Quality:',
      estimatedSize: 'Estimated File Size:',
      dimensionsLabel: 'Output Dimensions:',
      downloadBtn: 'Download Final Image',
      copyPngBtn: 'Copy PNG to Clipboard',
      copiedNotice: 'Copied transparent PNG to clipboard',
    },
    bulk: {
      dropTitle: 'Drag & drop dozens of images for Bulk Cutout (50+ files)',
      dropSubtitle: 'Sequential RAM-safe batch queue with live previews & 1-click ZIP archive download',
      selectFilesBtn: 'Add Images to Batch',
      startQueueBtn: 'Start Batch Processing',
      pauseQueueBtn: 'Pause Queue',
      clearAllBtn: 'Clear Queue',
      downloadZipBtn: 'تحميل الكل مضغوطاً (ZIP)',
      watermarkLabel: 'Global Watermark (Optional):',
      watermarkPlaceholder: 'Enter studio watermark or leave blank...',
      queueStats: 'Completed {done} of {total} images',
      statusQueued: 'Queued',
      statusProcessing: 'Cutting...',
      statusDone: 'Done',
      statusError: 'Error',
      downloadSingle: 'Download',
      openInStudio: 'Edit in Studio',
      emptyQueueHint: 'No batch images yet. Drop multiple JPG/PNG/WebP/AVIF files to process them sequentially.',
    },
    progress: {
      loadingModel: 'Initializing neural engine in browser...',
      downloadingWeights: 'Downloading engine weights (cached for future runs)',
      processingCutout: 'Extracting alpha mask and refining subject edges...',
      fallbackNotice: 'Automatically switched to Smart Local Engine for uninterrupted processing.',
      completedNotice: 'Background removed cleanly',
      errorGeneric: 'Could not process image. Please try another file.',
    },
  },
  fr: {
    dir: 'ltr',
    langLabel: 'Français',
    homeBtn: 'Accueil',
    studioTitle: 'BG RE — Studio IA de Détourage & Création Photo',
    studioSubtitle: 'Détourage Neuronal Triple Moteur · Compositeur Multi-Calques · Lot ZIP',
    privacyBadge: 'Studio Haute Précision · Traitement Rapide',
    singleMode: 'Studio Unique (4K)',
    bulkMode: 'Mode Lot (50+)',
    themeNoir: 'Noir Absolu (#000)',
    themeAlabaster: 'Albâtre Studio',
    engineLabel: 'Moteur IA :',
    engines: {
      smart_local: {
        name: 'Moteur Local Intelligent',
        badge: 'Défaut · Rapide',
        desc: 'Détourage neuronal local avec mise en cache instantanée',
      },
      studio_local: {
        name: 'Précision Studio Locale',
        badge: 'Cheveux & Détails',
        desc: 'Haute précision locale pour les contours complexes',
      },
      cloud_ultra: {
        name: 'Moteur Cloud Ultra',
        badge: 'Cloud · Haute Précision',
        desc: 'Traitement cloud haute précision pour les contours fins',
      },
      bria_rmbg_2: {
        name: 'Bria RMBG 2.0 (Ultra)',
        badge: 'Cheveux Fins & Verre',
        desc: 'Détourage alpha de pointe pour mèches fines et objets translucides',
      },
      birefnet_dynamic: {
        name: 'BiRefNet Dynamic (4K)',
        badge: 'Référence Bilatérale',
        desc: 'Segmentation haute résolution à double référence pour sujets complexes',
      },
    },
    uploadTitle: 'Glissez-déposez votre image ici ou parcourir',
    uploadSubtitle: 'Compatible JPG, PNG, WebP et AVIF jusqu’en 4K avec détourage instantané',
    uploadBtn: 'Choisir une image',
    trySamplePortrait: 'Essayer un portrait',
    trySampleProduct: 'Essayer un produit',
    reprocessBtn: 'Redétourer avec ce moteur',
    resetAllBtn: 'Nouvelle image',
    compareCurtainLabel: 'Glisser le rideau Avant / Après',
    beforeLabel: 'Avant',
    afterLabel: 'Après',
    viewCompare: 'Rideau Avant/Après',
    viewComposite: 'Canevas Studio',
    viewMaskBrush: 'Pinceau Masque',
    zoomIn: 'Zoom +',
    zoomOut: 'Zoom -',
    zoomReset: 'Ajuster',
    undoBtn: 'Annuler (Ctrl+Z)',
    redoBtn: 'Rétablir (Ctrl+Y)',
    tabs: {
      background: 'Fond & Bokeh',
      text: 'Texte Derrière Sujet',
      effects: 'Contour & Ombre',
      brush: 'Pinceau Magique',
      adjust: 'Couleurs & Format',
      export: 'Export Intelligent',
    },
    bg: {
      title: 'Studio d’Arrière-Plan & Flou Bokeh DSLR',
      transparent: 'Transparent',
      solid: 'Couleur Unie',
      gradient: 'Dégradé Mesh',
      customImage: 'Image Perso',
      bokeh: 'Bokeh Portrait DSLR',
      uploadCustomBg: 'Importer une image de fond',
      bokehIntensity: 'Intensité du flou Bokeh DSLR',
      bokehHint: 'Garde le sujet parfaitement net tout en floutant l’arrière-plan original.',
      customColor: 'Couleur :',
      colors: {
        white: 'Blanc Pur',
        studioGray: 'Gris Studio',
        noirBlack: 'Noir Absolu',
        royalBlue: 'Bleu Royal',
        emerald: 'Émeraude',
        crimson: 'Cramoisi',
      },
      gradients: {
        aurora: 'Aurore Boréale',
        sunset: 'Coucher Doré',
        cyberNoir: 'Cyber Noir',
        champagne: 'Champagne',
        emeraldMist: 'Brume Émeraude',
        velvetRose: 'Rose Velours',
      },
    },
    text: {
      title: 'Typographie & Texte Derrière le Sujet',
      addLayerBtn: 'Ajouter un calque texte',
      defaultSampleText: 'STUDIO CRÉATIF',
      behindSubject: 'Derrière le sujet',
      inFrontSubject: 'Devant le sujet',
      textContent: 'Texte :',
      fontFamily: 'Police :',
      fontSize: 'Taille',
      textColor: 'Couleur',
      strokeWidth: 'Contour',
      strokeColor: 'Couleur contour',
      shadowBlur: 'Ombre du texte',
      rotation: 'Rotation',
      opacity: 'Opacité',
      dragHint: 'Astuce : Faites glisser le texte directement sur le canevas.',
      deleteLayer: 'Supprimer',
      emptyHint: 'Ajoutez un texte pour le placer derrière ou devant votre sujet détouré.',
    },
    effects: {
      title: 'Bordure Autocollant (Sticker) & Ombre Portée',
      stickerBorderTitle: 'Contour Sticker Dilaté',
      stickerWidth: 'Épaisseur du contour',
      stickerColor: 'Couleur du contour',
      dropShadowTitle: 'Ombre Portée Directionnelle',
      enableShadow: 'Activer l’ombre portée',
      shadowOffsetX: 'Décalage X',
      shadowOffsetY: 'Décalage Y',
      shadowBlur: 'Flou de l’ombre',
      shadowOpacity: 'Opacité de l’ombre',
      shadowColor: 'Couleur de l’ombre',
    },
    brush: {
      title: 'Pinceau Magique (Effacer & Restaurer)',
      enableBrush: 'Activer la retouche au pinceau',
      eraseMode: 'Effacer (Erase)',
      restoreMode: 'Restaurer l’original',
      brushSize: 'Taille du pinceau',
      resetMask: 'Réinitialiser le masque IA',
      brushHint: 'Peignez directement sur l’image pour affiner le masque avec Annuler/Rétablir (Ctrl+Z / Ctrl+Y).',
    },
    adjust: {
      title: 'Étalonnage Couleur & Formats Prédéfinis',
      targetSubject: 'Sujet Détouré',
      targetBackground: 'Arrière-Plan',
      brightness: 'Luminosité',
      contrast: 'Contraste',
      saturation: 'Saturation',
      warmth: 'Chaleur',
      resetAdjust: 'Réinitialiser les couleurs',
      aspectTitle: 'Formats prédéfinis en 1 clic :',
      aspects: {
        original: 'Format Original',
        '1:1': 'Carré 1:1 (1080×1080)',
        '16:9': 'Paysage 16:9 (1920×1080)',
        '9:16': 'Story 9:16 (1080×1920)',
        id_photo: 'Photo d’identité (3.5×4.5)',
      },
    },
    exportTab: {
      title: 'Export Intelligent & Taille Estimée',
      formatLabel: 'Format :',
      qualityLabel: 'Qualité :',
      estimatedSize: 'Taille estimée :',
      dimensionsLabel: 'Dimensions :',
      downloadBtn: 'Télécharger l’image',
      copyPngBtn: 'Copier PNG',
      copiedNotice: 'PNG transparent copié dans le presse-papiers',
    },
    bulk: {
      dropTitle: 'Glissez-déposez des dizaines d’images pour le détourage en lot (50+)',
      dropSubtitle: 'File séquentielle optimisée en mémoire avec téléchargement ZIP en un clic',
      selectFilesBtn: 'Ajouter des images',
      startQueueBtn: 'Démarrer le lot',
      pauseQueueBtn: 'Pause',
      clearAllBtn: 'Vider la liste',
      downloadZipBtn: 'تحميل الكل مضغوطاً (ZIP)',
      watermarkLabel: 'Filigrane global (optionnel) :',
      watermarkPlaceholder: 'Texte du filigrane...',
      queueStats: '{done} sur {total} images traitées',
      statusQueued: 'En attente',
      statusProcessing: 'Détourage...',
      statusDone: 'Terminé',
      statusError: 'Erreur',
      downloadSingle: 'Télécharger',
      openInStudio: 'Ouvrir au studio',
      emptyQueueHint: 'Aucune image dans le lot. Ajoutez plusieurs fichiers pour les détourer automatiquement.',
    },
    progress: {
      loadingModel: 'Initialisation du moteur neuronal local...',
      downloadingWeights: 'Téléchargement initial du moteur',
      processingCutout: 'Extraction du masque alpha haute précision...',
      fallbackNotice: 'Bascule transparente vers le Moteur Local Intelligent.',
      completedNotice: 'Arrière-plan supprimé avec succès',
      errorGeneric: 'Impossible de traiter cette image.',
    },
  },
  'pt-BR': {
    dir: 'ltr',
    langLabel: 'Português',
    homeBtn: 'Início',
    studioTitle: 'BG RE — Estúdio IA de Remoção de Fundo & Criação',
    studioSubtitle: 'Recorte Neural Triplo · Compositor Multi-Camadas · Lote ZIP',
    privacyBadge: 'Estúdio de Alta Precisão · Processamento Rápido',
    singleMode: 'Estúdio Único (4K)',
    bulkMode: 'Modo em Lote (50+)',
    themeNoir: 'Noir Preto (#000)',
    themeAlabaster: 'Alabastro Diurno',
    engineLabel: 'Motor IA:',
    engines: {
      smart_local: {
        name: 'Motor Local Inteligente',
        badge: 'Padrão · Rápido',
        desc: 'Recorte neural no navegador com cache instantâneo',
      },
      studio_local: {
        name: 'Precisão Studio Local',
        badge: 'Fios & Bordas Finas',
        desc: 'Alta precisão local para cabelos e contornos complexos',
      },
      cloud_ultra: {
        name: 'Motor Nuvem Ultra',
        badge: 'Nuvem · Alta Precisão',
        desc: 'Processamento em nuvem de alta precisão para detalhes finos',
      },
      bria_rmbg_2: {
        name: 'Bria RMBG 2.0 (Ultra)',
        badge: 'Fios Finos & Vidro',
        desc: 'Recorte alfa avançado para fios de cabelo finos e bordas translúcidas',
      },
      birefnet_dynamic: {
        name: 'BiRefNet Dynamic (4K)',
        badge: 'Referência Bilateral',
        desc: 'Segmentação bilateral em alta resolução para sujeitos complexos em 4K',
      },
    },
    uploadTitle: 'Arraste e solte sua imagem aqui ou procure',
    uploadSubtitle: 'Suporta JPG, PNG, WebP e AVIF até 4K com recorte transparente imediato',
    uploadBtn: 'Escolher Imagem',
    trySamplePortrait: 'Testar Retrato',
    trySampleProduct: 'Testar Produto',
    reprocessBtn: 'Recortar com Motor Atual',
    resetAllBtn: 'Nova Imagem',
    compareCurtainLabel: 'Arraste a cortina Antes / Depois',
    beforeLabel: 'Antes',
    afterLabel: 'Depois',
    viewCompare: 'Cortina Antes/Depois',
    viewComposite: 'Tela do Estúdio',
    viewMaskBrush: 'Pincel de Máscara',
    zoomIn: 'Zoom +',
    zoomOut: 'Zoom -',
    zoomReset: 'Ajustar',
    undoBtn: 'Desfazer (Ctrl+Z)',
    redoBtn: 'Refazer (Ctrl+Y)',
    tabs: {
      background: 'Fundo & Bokeh',
      text: 'Texto Atrás do Sujeito',
      effects: 'Adesivo & Sombra',
      brush: 'Pincel Mágico',
      adjust: 'Cores & Proporção',
      export: 'Exportação Inteligente',
    },
    bg: {
      title: 'Estúdio de Fundo & Desfoque Bokeh DSLR',
      transparent: 'Transparente',
      solid: 'Cor Sólida',
      gradient: 'Gradiente Mesh',
      customImage: 'Imagem Própria',
      bokeh: 'Bokeh Retrato DSLR',
      uploadCustomBg: 'Enviar imagem de fundo',
      bokehIntensity: 'Intensidade do Bokeh DSLR',
      bokehHint: 'Mantém o sujeito nítido enquanto desfoca suavemente o fundo original da foto.',
      customColor: 'Cor:',
      colors: {
        white: 'Branco Puro',
        studioGray: 'Cinza Estúdio',
        noirBlack: 'Preto Noir',
        royalBlue: 'Azul Real',
        emerald: 'Esmeralda',
        crimson: 'Carmesim',
      },
      gradients: {
        aurora: 'Aurora Boreal',
        sunset: 'Pôr do Sol',
        cyberNoir: 'Cyber Noir',
        champagne: 'Champanhe',
        emeraldMist: 'Névoa Esmeralda',
        velvetRose: 'Rosa Veludo',
      },
    },
    text: {
      title: 'Tipografia & Texto Atrás do Sujeito',
      addLayerBtn: 'Adicionar camada de texto',
      defaultSampleText: 'ESTÚDIO PRO',
      behindSubject: 'Atrás do Sujeito',
      inFrontSubject: 'Na Frente do Sujeito',
      textContent: 'Texto:',
      fontFamily: 'Fonte:',
      fontSize: 'Tamanho',
      textColor: 'Cor do Texto',
      strokeWidth: 'Contorno',
      strokeColor: 'Cor do Contorno',
      shadowBlur: 'Sombra do Texto',
      rotation: 'Rotação',
      opacity: 'Opacidade',
      dragHint: 'Dica: Arraste o texto diretamente na tela para posicioná-lo.',
      deleteLayer: 'Excluir Camada',
      emptyHint: 'Adicione uma camada de texto para criar títulos atrás ou na frente do sujeito.',
    },
    effects: {
      title: 'Borda de Adesivo (Sticker) & Sombra Projetada',
      stickerBorderTitle: 'Contorno de Adesivo Dilatado',
      stickerWidth: 'Largura da Borda',
      stickerColor: 'Cor da Borda',
      dropShadowTitle: 'Sombra Projetada de Estúdio',
      enableShadow: 'Ativar Sombra Realista',
      shadowOffsetX: 'Deslocamento X',
      shadowOffsetY: 'Deslocamento Y',
      shadowBlur: 'Suavidade (Blur)',
      shadowOpacity: 'Opacidade da Sombra',
      shadowColor: 'Cor da Sombra',
    },
    brush: {
      title: 'Pincel Mágico (Apagar & Restaurar Máscara)',
      enableBrush: 'Ativar Pintura Direta na Tela',
      eraseMode: 'Apagar (Erase)',
      restoreMode: 'Restaurar Original',
      brushSize: 'Tamanho do Pincel',
      resetMask: 'Restaurar Máscara IA',
      brushHint: 'Pinte sobre a imagem para refinar detalhes com suporte completo a Ctrl+Z / Ctrl+Y.',
    },
    adjust: {
      title: 'Ajuste de Cores Independente & Proporções',
      targetSubject: 'Sujeito Recortado',
      targetBackground: 'Camada de Fundo',
      brightness: 'Brilho',
      contrast: 'Contraste',
      saturation: 'Saturação',
      warmth: 'Temperatura',
      resetAdjust: 'Redefinir Cores',
      aspectTitle: 'Proporções Prontas em 1 Clique:',
      aspects: {
        original: 'Original',
        '1:1': 'Quadrado 1:1 (1080×1080)',
        '16:9': 'Paisagem 16:9 (1920×1080)',
        '9:16': 'Story 9:16 (1080×1920)',
        id_photo: 'Foto 3x4 / Documento (3.5×4.5)',
      },
    },
    exportTab: {
      title: 'Exportação Inteligente & Tamanho Estimado',
      formatLabel: 'Formato:',
      qualityLabel: 'Qualidade:',
      estimatedSize: 'Tamanho estimado:',
      dimensionsLabel: 'Dimensões:',
      downloadBtn: 'Baixar Imagem Final',
      copyPngBtn: 'Copiar PNG',
      copiedNotice: 'PNG transparente copiado para a área de transferência',
    },
    bulk: {
      dropTitle: 'Arraste dezenas de imagens para Recorte em Lote (50+ arquivos)',
      dropSubtitle: 'Fila sequencial segura para memória com prévia ao vivo e download ZIP',
      selectFilesBtn: 'Adicionar Imagens',
      startQueueBtn: 'Iniciar Lote',
      pauseQueueBtn: 'Pausar',
      clearAllBtn: 'Limpar Fila',
      downloadZipBtn: 'تحميل الكل مضغوطاً (ZIP)',
      watermarkLabel: 'Marca d’água global (opcional):',
      watermarkPlaceholder: 'Texto da marca d’água...',
      queueStats: '{done} de {total} imagens concluídas',
      statusQueued: 'Na fila',
      statusProcessing: 'Recortando...',
      statusDone: 'Concluído',
      statusError: 'Erro',
      downloadSingle: 'Baixar',
      openInStudio: 'Editar no Estúdio',
      emptyQueueHint: 'Nenhuma imagem na fila. Solte vários arquivos para processar e baixar em ZIP.',
    },
    progress: {
      loadingModel: 'Inicializando motor neural no navegador...',
      downloadingWeights: 'Baixando dados do motor pela primeira vez',
      processingCutout: 'Extraindo máscara alfa e refinando bordas...',
      fallbackNotice: 'Alternado automaticamente para o Motor Local Inteligente.',
      completedNotice: 'Fundo removido com sucesso',
      errorGeneric: 'Não foi possível processar a imagem.',
    },
  },
};

export function loadBgReLang(): BgReLang {
  if (typeof window === 'undefined') return 'ar';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en' || saved === 'fr' || saved === 'pt-BR') {
      return saved;
    }
  } catch {
    /* ignore */
  }
  return 'ar';
}

export function saveBgReLang(lang: BgReLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}

export function loadBgReTheme(): BgReStudioTheme {
  if (typeof window === 'undefined') return 'noir';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'noir' || saved === 'alabaster') {
      return saved;
    }
  } catch {
    /* ignore */
  }
  return 'noir';
}

export function saveBgReTheme(theme: BgReStudioTheme): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
}
