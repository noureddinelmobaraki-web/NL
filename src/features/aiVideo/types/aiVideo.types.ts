export type AiVideoStudioTab = 'generate' | 'avatar' | 'gallery';

export type AiVideoGenerationMode =
  | 't2v'
  | 'i2v'
  | 'first_last'
  | 'video_upscale'
  | 'driving_video_portrait'
  | 'video_lipsync'
  | 'character_animate'
  | 'audio_avatar'
  | 'audio_portrait';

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
  | 'echo_mimic';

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
}

export interface AiVideoJobDiagnostic {
  spaceId?: string;
  spaceBaseUrl?: string;
  apiName?: string;
  elapsedMs?: number;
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
  status: 'starting' | 'polling' | 'completed' | 'failed';
  statusMessageAr: string;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  createdAt: number;
  finishedAt: number | null;
  diagnostics?: AiVideoJobDiagnostic;
}
