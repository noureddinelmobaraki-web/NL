export type AiVideoSubWindowId =
  | 'generate'
  | 'upscale_vfi'
  | 'matting_erase'
  | 'relight_foley'
  | 'avatar_dub_swap';

export type AiVideoStudioTab =
  | AiVideoSubWindowId
  | 'avatar'
  | 'gallery'
  | 'explore'
  | 'admin';

export type AiVideoExploreSortMode = 'top' | 'recent';

export interface VaultVideoRecord {
  id: string;
  userKey: string;
  authorName: string;
  isGuest?: boolean;
  videoPath: string;
  videoUrl: string;
  prompt: string;
  negativePrompt?: string;
  modelId: string;
  modelTitleAr: string;
  mode: string;
  aspectRatio: AiVideoAspectRatio;
  durationSec: number;
  syncAudio?: boolean;
  isPublic: boolean;
  featured?: boolean;
  starsCount: number;
  avgRating: number;
  createdAt: string;
}

export type AiVideoMode =
  | 't2v'
  | 'i2v'
  | 'first_last'
  | 'lipsync'
  | 'video_edit'
  | 'camera_control'
  | 'upscale';

export type AiVideoGenerationMode =
  | AiVideoMode
  | 'video_upscale'
  | 'upscale_vfi'
  | 'matting_erase'
  | 'relight_foley'
  | 'avatar_dub_swap'
  | 'driving_video_portrait'
  | 'video_lipsync'
  | 'character_animate'
  | 'audio_avatar'
  | 'audio_portrait';

export type AiVideoCameraPreset =
  | 'Dolly In'
  | 'Dolly Out'
  | 'Pan Left'
  | 'Pan Right'
  | 'Tilt Up'
  | 'Orbit';

export type AiVideoRelightLookId =
  | 'golden_hour'
  | 'cyberpunk_neon'
  | 'studio_softbox'
  | 'moonlit_noir'
  | 'sunset_rim'
  | 'rainy_street'
  | 'warm_candle'
  | 'arctic_frost'
  | 'desert_noon'
  | 'emerald_forest'
  | 'stage_spotlight'
  | 'film_amber';

export type AiVideoModelId =
  | 'ltx_2_5'
  | 'minimax_h3_turbo'
  | 'pi_h3'
  | 'ltx_2_3'
  | 'ltx_2_3_flf'
  | 'kandinsky_6_pro'
  | 'wan_2_2_faster'
  | 'wan_2_2_preview2'
  | 'hunyuan_video_1_5'
  | 'framepack_f1'
  | 'kandinsky_6_vsr'
  | 'live_portrait'
  | 'latent_sync'
  | 'wan_2_2_animate'
  | 'omni_avatar'
  | 'echo_mimic'
  | 'helios_14b_realtime'
  | 'ltx_2_3_sync'
  | 'ovi_1_1_zerogpu'
  | 'ltx_2_turbo'
  | 'longcat_avatar_1_6'
  | 'ltx_2_3_clean_plate'
  | 'ltx_2_3_outpaint'
  | 'ltx_2_camera_dolly'
  | 'wan_2_1_vace_fast'
  | 'live_edit_v2v'
  | 'fastwan_2_2_5b'
  | 'self_forcing_stream'
  | 'api_zhipu_cogvideox_flash'
  | 'api_poll_seedance_2_5'
  | 'api_poll_seedance_2_5_flash'
  | 'api_poll_seedance_2_0'
  | 'api_poll_veo_3_1_fast'
  | 'api_poll_wan_3_0'
  | 'api_poll_kling_4_0_flash'
  | 'api_poll_minimax_h3'
  | 'api_poll_grok_video_1_5'
  | 'api_wavespeed_wan_3_0'
  | 'api_wavespeed_seedance_2_5_flash'
  | 'api_siliconflow_wan2_2'
  | 'api_vidu_q3_pro'
  // Part 3 Video Upscalers & VFI
  | 'flashvsr_plus_4k'
  | 'seedvr2_7b_video'
  | 'swift_vr_video'
  | 'ltx_2_3_spatial_upscaler'
  | 'ltx_2_3_deblur'
  | 'seedvr2_long_20s'
  | 'relay_vsr'
  | 'star_vsr'
  | 'svfr_face_colorize'
  | 'stream_diffvsr'
  | 'media_upscaler_swinir'
  | 'realesrgan_video_8x'
  | 'kramp_video_face_audio'
  | 'rife_120fps'
  | 'api_poll_p_video_upscale'
  | 'api_wavespeed_video_upscaler'
  // Part 3 Matting, Erase, Relight & Foley, Dubbing/Face-Swap
  | 'mat_anyone_1080p'
  | 'sam2_sam3_matting'
  | 'sam3_video_track'
  | 'propainter_erase'
  | 'diffueraser_video'
  | 'ltx2_video_relight'
  | 'hunyuan_video_foley'
  | 'xiaomi_controlfoley'
  | 'mmaudio_foley'
  | 'outoflipsync_dub'
  | 'ltx2_video_faceswap'
  | 'consis_id_portrait'
  | 'wan_2_2_ti2v_5b';

export type AiVideoAspectRatio = '16:9' | '9:16' | '1:1';

export interface AiVideoModelSpec {
  id: AiVideoModelId;
  rank: number;
  category: 'video' | 'lipsyncAvatar' | 'upscale';
  subWindow?: AiVideoSubWindowId;
  name?: string;
  titleAr: string;
  titleEn: string;
  badgeAr: string;
  descriptionAr: string;
  supportedModes: AiVideoGenerationMode[];
  syncAudio: boolean;
  maxDurationSec: number;
  defaultDurationSec: number;
  defaultSteps: number;
  minSteps: number;
  maxSteps: number;
  requiresFirstFrame?: boolean;
  requiresLastFrame?: boolean;
  requiresDrivingVideo?: boolean;
  requiresSourceVideo?: boolean;
  requiresSourceAudio?: boolean;
  providerKind?: 'zerogpu' | 'external_api';
  defaultConfiguredInWorker?: boolean;
}

export interface AiVideoJobDiagnostic {
  spaceId?: string;
  spaceBaseUrl?: string;
  apiName?: string;
  eventId?: string;
  latencyMs?: number;
  elapsedMs?: number;
  detail?: string;
  errorDetail?: string;
  appliedClamp?: { width: number; height: number; duration: number } | null;
}

export interface AiVideoJobItem {
  id: string;
  jobToken: string | null;
  modelId: AiVideoModelId;
  modelTitleAr: string;
  mode: AiVideoGenerationMode;
  prompt: string;
  negativePrompt: string;
  aspectRatio: AiVideoAspectRatio;
  durationSec: number;
  steps: number;
  syncAudio: boolean;
  cameraLoraPreset?: AiVideoCameraPreset | null;
  status: 'starting' | 'polling' | 'completed' | 'failed';
  statusMessageAr: string;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: number;
  finishedAt: number | null;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  appliedClamp?: { width: number; height: number; duration: number } | null;
  diagnostics?: AiVideoJobDiagnostic;
}
