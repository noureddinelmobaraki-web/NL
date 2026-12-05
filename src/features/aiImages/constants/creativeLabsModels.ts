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
  | 'depth_pbr'
  | 'colorize_art'
  | 'game_pbr_pixel'
  | 'erase_relight'
  | 'svg_360_3d'
  | 'ocr_code_forensics';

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
  | 'normal_map_hd'
  // Dec 2026 Expansion (21 rare Creative Lab tools)
  | 'bw_colorize_text'
  | 'krea2_lineart_color'
  | 'chord_pbr_maps'
  | 'matfuse_pbr'
  | 'hex_game_maker'
  | 'face_to_pixel_art'
  | 'object_clear_shadows'
  | 'lbm_relighting'
  | 'unlimited_svg'
  | 'omnisvg_3b'
  | 'dit360_vr_pano'
  | 'pager_360_depth'
  | 'apple_sharp_3dgs'
  | 'depth_anything_3'
  | 'map_anything_3d'
  | 'stable_design_rooms'
  | 'magic_quill_sketch'
  | 'inkling2_ui_code'
  | 'deepseek_ocr_md'
  | 'lighton_ocr_3'
  | 'remot_ai_detector';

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
  outputsGlb?: boolean;
  outputsText?: boolean;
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
  {
    id: 'colorize_art',
    labelAr: 'تلوين السكتشات والصور القديمة',
    descAr: 'تلوين الصور التراثية بالأبيض والأسود ورسوم الخطوط بتوجيه نصي',
  },
  {
    id: 'game_pbr_pixel',
    labelAr: 'أصول الألعاب وخامات PBR والبيكسل',
    descAr: 'توليد خامات PBR وأيقونات ألعاب سداسية وتحويل الوجوه لفن البيكسل',
  },
  {
    id: 'erase_relight',
    labelAr: 'مسح العناصر وإزالة الظلال والإضاءة',
    descAr: 'إزالة العناصر مع ظلالها وانعكاساتها وإعادة إضاءة المشهد بدقة',
  },
  {
    id: 'svg_360_3d',
    labelAr: 'فيكتور SVG، بانوراما 360 وعمق 3D',
    descAr: 'فيكتور متطور، صور بانوراما VR 360، غرف معمارية ومجسمات ثلاثية الأبعاد',
  },
  {
    id: 'ocr_code_forensics',
    labelAr: 'OCR، كود الواجهات وكشف الذكاء',
    descAr: 'تحويل التصاميم لكود، استخراج النصوص والمستندات، وفحص أصالة الصور',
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

  // Category 6: Colorize & Art (2)
  {
    id: 'bw_colorize_text',
    rank: 22,
    category: 'colorize_art',
    name: 'BW Colorize by Text — تلوين الصور بالتوجيه النصي',
    badgeAr: 'تلوين نصي',
    descAr: 'تلوين الصور القديمة بالأبيض والأسود مع تحديد الألوان بدقة عبر وصفك النصي.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'krea2_lineart_color',
    rank: 23,
    category: 'colorize_art',
    name: 'Krea LineArt Colorizer — تلوين وتظليل الرسومات الخطية',
    badgeAr: 'تلوين خطي',
    descAr: 'يحول السكتشات والرسوم الخطية النظيفة إلى لوحات فنية ملونة بإضاءة احترافية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 7: Game Assets, PBR & Pixel Art (4)
  {
    id: 'chord_pbr_maps',
    rank: 24,
    category: 'game_pbr_pixel',
    name: 'CHORD PBR Maps — استخراج خرائط Albedo و Roughness',
    badgeAr: 'خرائط PBR',
    descAr: 'استخراج خرائط الخامات الأساسية والخشونة والانعكاس من أي صورة مادة جاهزة للألعاب.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'matfuse_pbr',
    rank: 25,
    category: 'game_pbr_pixel',
    name: 'MatFuse PBR Studio — توليد مواد وخامات ثلاثية الأبعاد',
    badgeAr: 'توليد خامات',
    descAr: 'إنشاء خامات وأنسجة واقعية قابلة للتكرار السلس مع دعم التوجيه النصي والصوري.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'hex_game_maker',
    rank: 26,
    category: 'game_pbr_pixel',
    name: 'Hex Game Asset Maker — صانع الأيقونات وبلاطات الألعاب',
    badgeAr: 'أصول ألعاب',
    descAr: 'توليد عناصر ومجسمات سداسية وأيقونات ألعاب ثنائية وثلاثية الأبعاد متناسقة الأسلوب.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'face_to_pixel_art',
    rank: 27,
    category: 'game_pbr_pixel',
    name: 'Face-to-Pixel-Art — تحويل الصور لفن البيكسل الكلاسيكي',
    badgeAr: 'فن البيكسل',
    descAr: 'يحوّل صور البورتريه والشخصيات إلى رسوم Pixel Art كلاسيكية عالية الجاذبية للألعاب.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 8: Object Erase, Shadow Removal & Relight (2)
  {
    id: 'object_clear_shadows',
    rank: 28,
    category: 'erase_relight',
    name: 'ObjectClear Shadows — مسح العنصر مع ظلاله وانعكاساته',
    badgeAr: 'مسح + ظلال',
    descAr: 'يزيل العنصر المحدد بالقناع مع تنظيف ظلاله وانعكاساته على الأرض والماء تلقائياً.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'lbm_relighting',
    rank: 29,
    category: 'erase_relight',
    name: 'LBM Relighting Studio — إعادة إضاءة طبيعية متقدمة',
    badgeAr: 'إضاءة طبيعية',
    descAr: 'تعديل اتجاه ونعومة الإضاءة الساقطة على الأشخاص والمنتجات بواقعية فيزيائية متكاملة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: true,
    outputsSvg: false,
  },

  // Category 9: SVG Vectors, 360 VR & 3D Depth (9)
  {
    id: 'unlimited_svg',
    rank: 30,
    category: 'svg_360_3d',
    name: 'UnlimitedSVG Studio — تحويل متقدم لرسومات فيكتور SVG',
    badgeAr: 'فيكتور SVG',
    descAr: 'يبني ملفات SVG نظيفة ومنظمة الطبقات من الصور والرسومات بأعلى دقة هندسية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: true,
  },
  {
    id: 'omnisvg_3b',
    rank: 31,
    category: 'svg_360_3d',
    name: 'OmniSVG 3B — تصميم أيقونات وشعارات SVG متكاملة',
    badgeAr: 'شعارات SVG',
    descAr: 'توليد شعارات ورموز فيكتور معقدة قابلة للتعديل والتكبير الفوري بلا فقدان للجودة.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: true,
  },
  {
    id: 'dit360_vr_pano',
    rank: 32,
    category: 'svg_360_3d',
    name: 'DiT360 VR Panorama — توليد مشاهد بانوراما 360 درجة',
    badgeAr: 'بانوراما 360 VR',
    descAr: 'إنشاء صور بانورامية كروية متصلة الأطراف (Equirectangular) لبيئات الواقع الافتراضي.',
    requiresStartImage: false,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'pager_360_depth',
    rank: 33,
    category: 'svg_360_3d',
    name: 'PaGeR 360 Depth — استخراج خريطة العمق البانورامية 360',
    badgeAr: 'عمق 360 درجة',
    descAr: 'حساب خرائط العمق الهندسية لصور البانوراما الكروية 360 درجة لاستخدامها في المحركات ثلاثية الأبعاد.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'apple_sharp_3dgs',
    rank: 34,
    category: 'svg_360_3d',
    name: 'SHARP 3D Reconstruction — تحويل الصورة لمشهد ومجسم 3D',
    badgeAr: 'مجسم 3D GLB',
    descAr: 'تحويل فوري لصورة واحدة إلى نموذج ومجسم ثلاثي الأبعاد تفاعلي قابل للمعاينة والتحميل.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsGlb: true,
  },
  {
    id: 'depth_anything_3',
    rank: 35,
    category: 'svg_360_3d',
    name: 'Depth Anything 3 — الجيل الثالث لخرائط العمق فائقة الدقة',
    badgeAr: 'عمق الجيل الثالث',
    descAr: 'أحدث محرك لاستخراج العمق المتري وتفاصيل المسافات بدقة فائقة في المشاهد المعقدة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'map_anything_3d',
    rank: 36,
    category: 'svg_360_3d',
    name: 'MapAnything 3D Mesh — بناء مجسمات ومناظير ثلاثية الأبعاد',
    badgeAr: 'إعادة بناء 3D',
    descAr: 'إعادة بناء البنية الهندسية للمشهد من الصورة وتصديرها بصيغة GLB ثلاثية الأبعاد.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsGlb: true,
  },
  {
    id: 'stable_design_rooms',
    rank: 37,
    category: 'svg_360_3d',
    name: 'StableDesign Rooms — إعادة تصميم الديكور الداخلي والغرف',
    badgeAr: 'تصميم داخلي',
    descAr: 'إعادة تأثيث وتجديد ديكور الغرف والمكاتب مع الحفاظ على جدران وأبعاد الغرفة الأصلية.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
  },
  {
    id: 'magic_quill_sketch',
    rank: 38,
    category: 'svg_360_3d',
    name: 'MagicQuill Studio — الرسم التفاعلي وتوجيه التعديلات بالفرشاة',
    badgeAr: 'تعديل بالفرشاة',
    descAr: 'إضافة عناصر أو تعديل الألوان والأشكال بدقة عالية اعتماداً على ضربات القناع والتوجيه.',
    requiresStartImage: true,
    supportsMaskImage: true,
    supportsRelightControls: false,
    outputsSvg: false,
  },

  // Category 10: OCR, UI-to-Code & AI Forensics (4)
  {
    id: 'inkling2_ui_code',
    rank: 39,
    category: 'ocr_code_forensics',
    name: 'Inkling2 UI-to-Code — تحويل تصميم الواجهة إلى كود برمجي',
    badgeAr: 'تصميم -> كود',
    descAr: 'يقرأ صورة واجهة المستخدم ويولد كود HTML/Tailwind نظيفاً وقابلاً للنسخ فوراً.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsText: true,
  },
  {
    id: 'deepseek_ocr_md',
    rank: 40,
    category: 'ocr_code_forensics',
    name: 'DeepSeek OCR Markdown — استخراج المستندات والجداول إلى Markdown',
    badgeAr: 'OCR مستندات',
    descAr: 'يحوّل صفحات الكتب والمستندات والجداول والمعادلات إلى نص Markdown منظم ودقيق.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsText: true,
  },
  {
    id: 'lighton_ocr_3',
    rank: 41,
    category: 'ocr_code_forensics',
    name: 'LightOn OCR Pro — قراءة الوثائق متعددة اللغات بدقة عالية',
    badgeAr: 'قارئ نصوص OCR',
    descAr: 'استخراج النصوص المطبوعة والمنسقة من الصور والفواتير والوثائق المعقدة بسرعة.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsText: true,
  },
  {
    id: 'remot_ai_detector',
    rank: 42,
    category: 'ocr_code_forensics',
    name: 'AI Image Forensics — فحص وكشف الصور المولّدة بالذكاء الاصطناعي',
    badgeAr: 'كشف التوليد',
    descAr: 'تحليل جنائي رقمي لبيان احتمالية توليد الصورة بالذكاء الاصطناعي وتفاصيل الفحص.',
    requiresStartImage: true,
    supportsMaskImage: false,
    supportsRelightControls: false,
    outputsSvg: false,
    outputsText: true,
  },
];

export function getCreativeLabModelById(id: CreativeLabModelId): CreativeLabModelSpec {
  return CREATIVE_LAB_MODELS.find((m) => m.id === id) || CREATIVE_LAB_MODELS[0];
}
