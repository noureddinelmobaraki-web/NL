export type AiVideoStudioTab = 'generate' | 'avatar' | 'gallery';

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
  | 'api_vidu_q3_pro';

export type AiVideoAspectRatio = '16:9' | '9:16' | '1:1';

export interface AiVideoModelSpec {
  id: AiVideoModelId;
  rank: number;
  category: 'video' | 'lipsyncAvatar' | 'upscale';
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
  diagnostics?: AiVideoJobDiagnostic;
}
