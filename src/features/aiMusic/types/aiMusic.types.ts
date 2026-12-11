export type AiMusicSubWindowId =
  | 'song_gen'
  | 'hum_live'
  | 'singing_vc'
  | 'midi_analysis'
  | 'sfx_clean_stems';

export type AiMusicMode =
  | 'song_gen'
  | 'hum_live'
  | 'singing_vc'
  | 'instrumental'
  | 'midi_analysis'
  | 'sfx_clean_stems'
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
  | 'audio_sr'
  // Part 3 Expansion (14 models)
  | 'yue_7b_song'
  | 'song_bloom_gen'
  | 'inspatio_music'
  | 'musicgen_melody_hum'
  | 'hum2song_studio'
  | 'jam_along_backing'
  | 'rvc_singing_cover'
  | 'yingmusic_svc'
  | 'basic_pitch_midi'
  | 'yourmt3_multitrack'
  | 'allin1_bpm_chords'
  | 'audioldm2_sfx'
  | 'tangoflux_foley'
  | 'deepfilternet_denoise'
  // Dec 2026 Part 3 Expansion (12 models)
  | 'minimax_music3_jam'
  | 'yue2_3b_song'
  | 'yue2_hum_to_song'
  | 'magenta_rt_2'
  | 'rvc_zero_vc'
  | 'skytnt_midi'
  | 'nvidia_music_flamingo'
  | 'notagen_classical'
  | 'resemble_enhance'
  | 'nvidia_reuse_audio'
  | 'audiox_sfx'
  | 'ezaudio_sfx'
  | 'song_generation_levo';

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
  subWindow: AiMusicSubWindowId;
  descriptionAr: string;
  controls: readonly AiMusicControlField[];
  arabicLyricsReady: boolean;
  defaultDurationSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  supportsCustomVocalReference: boolean;
  outputsLabelAr: string;
  outputKind?: 'audio' | 'midi' | 'json';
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
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  diagnostics?: AiMusicJobDiagnostic;
}
