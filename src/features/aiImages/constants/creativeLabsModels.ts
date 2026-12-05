/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 21 Creative Utility Lab engines across 5 categories for `/ai-images` 8th tab ("مختبرات إبداعية").
 * Strictly zero Unicode emojis & zero raw provider/infrastructure names.
 */

export type CreativeLabCategoryId =
  | 'sketch_control'
  | 'outpaint_fill'
  | 'relight_color'
  | 'stickers_svg'
  | 'depth_pbr';

export type CreativeLabModelId =
  | 'flux_canny_depth'
  | 'scribble_to_cinema'
  | 'lineart_anime_pro'
  | 'pose_skeleton_studio'
  | 'flux_fill_inpaint'
  | 'diffusers_outpaint_hd'
  | 'magic_eraser_object'
  | 'lama_cleaner_pro'
  | 'ic_light_relight'
  | 'ddcolor_colorizer'
  | 'deoldify_photo_restore'
  | 'hdr_tone_studio'
  | 'flux_sticker_maker'
  | 'starvector_svg_maker'
  | 'icon_craft_3d'
  | 'arabic_calligraphy_art'
  | 'depth_anything_v2_pro'
  | 'marigold_normals_pbr'
  | 'chord_pbr_materials'
  | 'lotus_depth_studio'
  | 'normal_map_hd';

export interface CreativeLabCategoryMeta {
  id: CreativeLabCategoryId;
  labelAr: string;
  descAr: string;
}

export interface CreativeLabModelSpec {
  id: CreativeLabModelId;
  rank: number;
  category: CreativeLabCategoryId;
  name: string;
  badgeAr: string;
  descAr: string;
  requiresStartImage: boolean;
  supportsMaskImage: boolean;
  supportsRelightControls: boolean;
  outputsSvg: boolean;
}

export const CREATIVE_LAB_CATEGORIES: readonly CreativeLabCategoryMeta[] = [
  {
    id: 'sketch_control',
    labelAr: 'الرسم والتوجيه البنائي',
    descAr: 'تحويل السكتشات والخطوط ووضعيات الجسم إلى أعمال سينمائية دقيقة',
  },
  {
    id: 'outpaint_fill',
    labelAr: 'التوسيع والترميم الذكي',
    descAr: 'توسيع حدود الصورة وتعبئة الفراغات ومسح العناصر غير المرغوبة',
  },
  {
    id: 'relight_color',
    labelAr: 'إعادة الإضاءة والتلوين',
    descAr: 'تحريك مصادر الإضاءة ثلاثياً وتلوين الصور القديمة ورفع المدى الديناميكي',
  },
  {
    id: 'stickers_svg',
    labelAr: 'الملصقات والفيكتور والخط',
    descAr: 'توليد ملصقات مفرغة، تحويل الرسوم لفيكتور SVG، وأيقونات ثلاثية الأبعاد وخط عربي',
  },
  {
    id: 'depth_pbr',
    labelAr: 'خرائط العمق والخامات PBR',
    descAr: 'استخراج خرائط العمق والنورمال وخامات الأسطح ثلاثية الأبعاد',
  },
];

export const CREATIVE_LAB_MODELS: readonly CreativeLabModelSpec[] = [
  // Category 1: Sketch & Control (4)
  {
    id: 'flux_canny_depth',
    rank: 1,
    category: 'sketch_control',
    name: 'FLUX ControlNet Union — الحواف والعمق',
    badgeAr: 'توجيه بنائي',
    descAr: 'توليد صور مطابقة لحواف التصميم أو خريطة العمق الهندسية بدقة معمارية عالية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'scribble_to_cinema',
    rank: 2,
    category: 'sketch_control',
    name: 'Scribble-to-Cinema — تحويل السكتش السريع',
    badgeAr: 'سكتش إلى واقع',
    descAr: 'تحويل أي رسم يدوي أولي أو شخبطة بسيطة إلى مشهد فوتوغرافي سينمائي مكتمل.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'lineart_anime_pro',
    rank: 3,
    category: 'sketch_control',
    name: 'Lineart Pro — تلوين وتفصيل الرسوم الخطية',
    badgeAr: 'تلوين خطي',
    descAr: 'يحوّل رسومات التحبير والمانجا والأنمي بالأبيض والأسود إلى لوحات ملونة بإضاءة متقدمة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'pose_skeleton_studio',
    rank: 4,
    category: 'sketch_control',
    name: 'Pose Skeleton Studio — توجيه وضعية الجسم',
    badgeAr: 'توجيه الوضعية',
    descAr: 'توليد شخصيات وأزياء ملتزمة تماماً بوضعية الهيكل الحركي في الصورة المرجعية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 2: Outpaint & Fill (4)
  {
    id: 'flux_fill_inpaint',
    rank: 5,
    category: 'outpaint_fill',
    name: 'FLUX.1 Fill Studio — التعبئة والاستبدال الذكي',
    badgeAr: 'تعبئة ذكية',
    descAr: 'تعديل أو استبدال جزء محدد داخل الصورة عبر القناع مع تناسق لوني وإضاءة طبيعية.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'diffusers_outpaint_hd',
    rank: 6,
    category: 'outpaint_fill',
    name: 'Image Outpaint HD — توسيع كادر الصورة',
    badgeAr: 'توسيع الكادر',
    descAr: 'تمديد جوانب أي صورة رأسياً أو أفقياً بذكاء لإكمال المشهد الخلفي بسلاسة تامة.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'magic_eraser_object',
    rank: 7,
    category: 'outpaint_fill',
    name: 'Magic Eraser — الممحاة السحرية للعناصر',
    badgeAr: 'مسح عناصر',
    descAr: 'إزالة الأشخاص أو الأسلاك أو الشعارات غير المرغوبة من الصورة وإعادة بناء الخلفية تلقائياً.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'lama_cleaner_pro',
    rank: 8,
    category: 'outpaint_fill',
    name: 'LaMa Cleaner Pro — ترميم النظافة الفائقة',
    badgeAr: 'ترميم فوري',
    descAr: 'مسح سريع ودقيق للعناصر والتشوهات الهندسية في الصور الفوتوغرافية.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 3: Relight & Color (4)
  {
    id: 'ic_light_relight',
    rank: 9,
    category: 'relight_color',
    name: 'IC-Light Relighting — إعادة الإضاءة التفاعلية',
    badgeAr: 'إضاءة ثلاثية',
    descAr: 'تغيير اتجاه ومزاج الإضاءة الساقطة على الأشخاص والمنتجات بواقعية استوديو كاملة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: true,
    outputsSvg: false,
  },
  {
    id: 'ddcolor_colorizer',
    rank: 10,
    category: 'relight_color',
    name: 'DDColor Vintage — تلوين الصور التاريخية',
    badgeAr: 'تلوين تراثي',
    descAr: 'تلوين الصور القديمة بالأبيض والأسود بألوان طبيعية غنية للبشرة والملابس والطبيعة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'deoldify_photo_restore',
    rank: 11,
    category: 'relight_color',
    name: 'Photo Restore Pro — ترميم الملامح والصور التالفة',
    badgeAr: 'ترميم بورتريه',
    descAr: 'معالجة الضبابية والخدوش القديمة واستعادة وضوح الوجه والتفاصيل بدقة فائقة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'hdr_tone_studio',
    rank: 12,
    category: 'relight_color',
    name: 'HDR Tone Studio — تحسين التباين والتفاصيل الدقيقة',
    badgeAr: 'معالجة HDR',
    descAr: 'موازنة الظلال والإبرازات الضوئية ومنح الصورة عمقاً سينمائياً عالي الدقة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 4: Stickers, Icons & SVG (4)
  {
    id: 'flux_sticker_maker',
    rank: 13,
    category: 'stickers_svg',
    name: 'Sticker Maker — صانع الملصقات الإبداعية',
    badgeAr: 'ملصقات',
    descAr: 'توليد ملصقات جذابة بحدود بيضاء نظيفة وتفاصيل كرتونية أو ثلاثية الأبعاد جاهزة للقص.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'starvector_svg_maker',
    rank: 14,
    category: 'stickers_svg',
    name: 'StarVector SVG — تحويل إلى فيكتور SVG قابل للتكبير',
    badgeAr: 'مخرجات SVG',
    descAr: 'يحوّل الشعارات والأيقونات والرسوم البسيطة إلى كود فيكتور SVG حقيقي قابل للتكبير بلا فقدان.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: true,
  },
  {
    id: 'icon_craft_3d',
    rank: 15,
    category: 'stickers_svg',
    name: '3D Icon Craft — صانع الأيقونات ثلاثية الأبعاد',
    badgeAr: 'أيقونات 3D',
    descAr: 'تصميم أيقونات تطبيقات وعلامات تجارية بملمس لامع وإضاءة استوديو ناعمة.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'arabic_calligraphy_art',
    rank: 16,
    category: 'stickers_svg',
    name: 'Arabic Calligraphy Art — فن الخط العربي الزخرفي',
    badgeAr: 'خط عربي',
    descAr: 'إنشاء لوحات فنية مستوحاة من الخط العربي والزخارف الهندسية الإسلامية والحديثة.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 5: Depth, PBR & Normals (5)
  {
    id: 'depth_anything_v2_pro',
    rank: 17,
    category: 'depth_pbr',
    name: 'Depth Anything V2 — خريطة العمق الهندسية',
    badgeAr: 'خريطة عمق',
    descAr: 'استخراج خريطة عمق عالية الدقة من أي صورة لاستخدامها في التضليل ثلاثي الأبعاد والضبابية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'marigold_normals_pbr',
    rank: 18,
    category: 'depth_pbr',
    name: 'Marigold Normals & Depth — خرائط العمق والاتجاهات',
    badgeAr: 'نورمال وعمق',
    descAr: 'تقدير دقيق لعمق المشهد وزوايا الأسطح الموجه للعمل مع محركات الألعاب والتصميم 3D.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'chord_pbr_materials',
    rank: 19,
    category: 'depth_pbr',
    name: 'MatSynth PBR — توليد خامات المواد ثلاثية الأبعاد',
    badgeAr: 'خامات PBR',
    descAr: 'إنشاء خامات وأسطح متصلة (خشب، معدن، رخام، قماش) جاهزة للإكساء ثلاثي الأبعاد.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'lotus_depth_studio',
    rank: 20,
    category: 'depth_pbr',
    name: 'Lotus Depth Studio — تحليل هندسي فائق للعمق والأسطح',
    badgeAr: 'هندسة العمق',
    descAr: 'تحليل عمق المشاهد الداخلية والمعمارية بحواف حادة وتدرجات ناعمة خالية من الضجيج.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'normal_map_hd',
    rank: 21,
    category: 'depth_pbr',
    name: 'Normal Map HD — استخراج خرائط السطح ثلاثي الأبعاد',
    badgeAr: 'Normal Map',
    descAr: 'توليد خريطة Normal Map تفصيلية لإبراز النقوش والتفاصيل الدقيقة في المجسمات.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
];

export function getCreativeLabModelById(id: CreativeLabModelId): CreativeLabModelSpec {
  return CREATIVE_LAB_MODELS.find((m) => m.id === id) || CREATIVE_LAB_MODELS[0];
}
