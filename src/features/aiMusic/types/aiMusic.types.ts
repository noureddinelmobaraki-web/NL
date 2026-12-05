export type AiMusicMode =
  | 'song_gen'
  | 'singing_vc'
  | 'instrumental'
  | 'stems_mastering';

export type AiMusicModelId =
  | 'ace_step_1_5'
  | 'heartmula'
  | 'diffrhythm_2'
  | 'diffrhythm'
  | 'soulx_singer'
  | 'omnivoice_singing'
  | 'seed_vc'
  | 'stable_audio_open'
  | 'musicgen_stereo'
  | 'bs_roformer_sep'
  | 'audio_sr';

export type AiMusicControlField =
  | 'stylePrompt'
  | 'lyrics'
  | 'durationSec'
  | 'bpm'
  | 'musicalKey'
  | 'timeSignature'
  | 'referenceAudio'
  | 'sourceAudio'
  | 'melodyAudio'
  | 'taskType'
  | 'pitchShift'
  | 'autoF0'
  | 'guidanceScale'
  | 'steps';

export type AceStepTaskType = 'text2music' | 'cover' | 'repaint';

export type AiMusicLyricsDialect =
  | 'ar_msa'
  | 'ar_darija_ma'
  | 'ar_egypt'
  | 'ar_gulf'
  | 'ar_levant'
  | 'en'
  | 'fr';

export interface AiMusicModelSpec {
  id: AiMusicModelId;
  rank: number;
  titleAr: string;
  titleEn: string;
  badgeAr: string;
  mode: AiMusicMode;
  descriptionAr: string;
  controls: readonly AiMusicControlField[];
  arabicLyricsReady: boolean;
  defaultDurationSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  supportsCustomVocalReference: boolean;
  outputsLabelAr: string;
}

export interface AiMusicSettings {
  stylePrompt: string;
  lyrics: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  timeSignature: '4/4' | '3/4' | '6/8';
  taskType: AceStepTaskType;
  pitchShift: number;
  autoF0: boolean;
  guidanceScale: number;
  steps: number;
  dialect: AiMusicLyricsDialect;
}

export interface AiMusicJobDiagnostic {
  spaceId?: string;
  spaceBaseUrl?: string;
  fallbackSpaceId?: string;
  apiName?: string;
  eventId?: string;
  endpoint?: string;
  adapter?: string;
  latencyMs?: number;
  detail?: string;
  errorDetail?: string;
}

export type AiMusicJobStatus = 'starting' | 'polling' | 'completed' | 'failed';

export interface AiMusicJob {
  id: string;
  jobToken: string | null;
  modelId: AiMusicModelId;
  modelTitleAr: string;
  mode: AiMusicMode;
  stylePrompt: string;
  lyrics: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  status: AiMusicJobStatus;
  statusMessageAr: string;
  audioUrl: string | null;
  secondaryAudioUrl: string | null;
  allAudioUrls: string[];
  createdAt: number;
  finishedAt: number | null;
  diagnostics?: AiMusicJobDiagnostic;
}
