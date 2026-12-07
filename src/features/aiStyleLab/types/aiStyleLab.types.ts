export type StyleLabWindowId =
  | 'face_swap'
  | 'fashion_tryon'
  | 'hair_age_makeup'
  | 'expressions'
  | 'character_sheets';

export type StyleLabModelId =
  // Window 1: Face Swap & Portrait Fusion (5)
  | 'inswapper_pro'
  | 'facefusion_zero'
  | 'roop_unleashed'
  | 'photomaker_v2_id'
  | 'pulid_flux_id'
  // Window 2: Virtual Try-On & Fashion (5)
  | 'catvton_flux_tryon'
  | 'idm_vton_hd'
  | 'ootdiffusion_outfit'
  | 'kolors_virtual_tryon'
  | 'fitdit_fashion'
  // Window 3: Hair, Age & Makeup (5)
  | 'hairfast_gan_pro'
  | 'hairdeck_3d_hair'
  | 'barbershop_hair'
  | 'sam_age_transform'
  | 'stable_makeup_pro'
  // Window 4: Facial Expressions & Pose (4)
  | 'liveportrait_image_expr'
  | 'expression_editor_3d'
  | 'arc2face_portrait'
  | 'emoportrait_studio'
  // Window 5: Character Sheets & Consistency (4)
  | 'instant_character_sheet'
  | 'consistent_character_multi'
  | 'hunyuan_custom_id'
  | 'flux_kontext_portrait_sheet'
  // Dec 2026 Expansion (20 models)
  | 'bfs_best_face_swap'
  | 'flux2_klein_faceswap'
  | 'minimax_h3_charswap'
  | 'uno_flux_multi'
  | 'dreamo_v1_1'
  | 'qwen21_turbo_faceswap'
  | 'fk9b_headswap'
  | 'leffa_tryon'
  | 'fashn_vton_1_5'
  | 'tryoffdiff_extract'
  | 'hairdeck_3d'
  | 'qwen21_viggle_hair_age'
  | 'stable_makeup'
  | 'expression_editor'
  | 'ani_portrait'
  | 'x_portrait'
  | 'character_forge_pro'
  | 'mv_adapter_sdxl'
  | 'easycontrol_ghibli'
  | 'qwen21_clay_sculpture';

export type StyleLabGarmentCategory = 'upper_body' | 'lower_body' | 'dresses';

export type StyleLabOutputFormat = 'image/png' | 'model/gltf-binary' | 'video/mp4';

export interface StyleLabDiagnostic {
  spaceId?: string;
  spaceBaseUrl?: string;
  apiName?: string;
  eventId?: string;
  detail?: string;
  errorDetail?: string;
  [key: string]: unknown;
}

export interface StyleLabModelSpec {
  id: StyleLabModelId;
  rank: number;
  window: StyleLabWindowId;
  titleAr: string;
  shortDescAr: string;
  badgeAr: string;
  outputs: StyleLabOutputFormat;
  requiresPrimaryImage: boolean;
  requiresSecondaryImage?: boolean;
  supportsDrivingVideo?: boolean;
  primaryLabelAr: string;
  secondaryLabelAr?: string;
  supportsPrompt?: boolean;
  supportsGarmentCategory?: boolean;
  supportsAgeSlider?: boolean;
  supportsExpressionSliders?: boolean;
  supportsHairControls?: boolean;
  supportsMakeupControls?: boolean;
}

export interface StyleLabJob {
  id: string;
  jobToken?: string;
  modelId: StyleLabModelId;
  modelTitleAr: string;
  window: StyleLabWindowId;
  prompt: string;
  negativePrompt?: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  createdAt: number;
  completedAt?: number;
  beforePreviewUrl?: string | null;
  outputUrl?: string;
  outputFormat: StyleLabOutputFormat;
  errorMessage?: string;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  adminDiagnostics?: StyleLabDiagnostic;
}
