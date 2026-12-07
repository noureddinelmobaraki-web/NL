export type VoiceCloningModelId =
  | 'chatterbox_multilingual'
  | 'higgs_audio_v3'
  | 'index_tts_2_5'
  | 'qwen3_tts'
  | 'fish_speech_1_5'
  | 'f5_tts'
  | 'zyphra_zonos'
  | 'cosyvoice_2'
  | 'vibevoice_1_5b'
  | 'kokoro_tts'
  | 'dia_1_6b'
  | 'chatterbox_turbo'
  | 'fish_drama_3'
  | 'fish_s2_pro'
  | 'scenema_audio'
  | 'lahgtna_omnivoice'
  | 'silma_tts_v1'
  | 'darija_xtts_2'
  | 'arabic_f5_tts_v2'
  | 'xtts_v2_multilingual'
  | 'megatts_3'
  | 'voxcpm_0_5b'
  | 'neutts_air'
  | 'amphion_maskgct'
  | 'kanitts_2_en'
  | 'api_fish_s3_pro_free'
  | 'api_inworld_tts_2'
  | 'api_camb_mars_8'
  | 'api_munsit_faseeh'
  | 'api_gradium_tts'
  | 'api_wavespeed_qwen3_clone';

export type VoiceCloningControlType =
  | 'language'
  | 'exaggeration'
  | 'cfgWeight'
  | 'temperature'
  | 'refTranscript'
  | 'speed'
  | 'emotionMode'
  | 'emotionVectors'
  | 'emotionAudio'
  | 'instructPrompt'
  | 'speakerTags'
  | 'paralinguisticTags'
  | 'stageDirections'
  | 'actionTags'
  | 'voiceDescription'
  | 'tashkeel'
  | 'accentIntensity'
  | 'steps';

export type VoiceCloningTierGroup = 'arabic_darija' | 'fast_global';

export type ExternalVoiceProviderKey = 'fish' | 'inworld' | 'camb' | 'gradium' | 'munsit';

export interface VoiceCloningModelSpec {
  id: VoiceCloningModelId;
  rank: number;
  titleAr: string;
  titleEn: string;
  badgeAr: string;
  descriptionAr: string;
  arabicNative: boolean;
  zeroShotClone: boolean;
  controls: VoiceCloningControlType[];
  recommendedSampleSec: [number, number];
  tierGroup?: VoiceCloningTierGroup;
  dialectFocus?: 'arabic_dialects' | 'moroccan_darija';
  supportsStageDirections?: boolean;
  supportsTashkeelHint?: boolean;
  providerKind?: 'zerogpu' | 'external_api';
  providerKey?: ExternalVoiceProviderKey;
  license?: string;
}

export interface EmotionVectorValues {
  happy: number;
  angry: number;
  sad: number;
  calm: number;
  surprised: number;
}

export interface SavedVoiceProfile {
  id: string;
  name: string;
  avatarEmojiOrColor: string;
  category: 'narrator' | 'podcast' | 'character' | 'custom';
  language: string;
  referenceTranscript: string;
  preferredModelId: VoiceCloningModelId;
  audioBlob: Blob;
  audioMimeType: string;
  durationSec: number;
  defaultSettings: {
    speed: number;
    exaggeration: number;
    cfgWeight: number;
    temperature: number;
    instructPrompt: string;
  };
  providerVoiceIds?: Partial<Record<ExternalVoiceProviderKey, string>>;
  createdAt: number;
  updatedAt: number;
}

export type VoiceCharacterProfile = SavedVoiceProfile;

export interface SerializedVoiceProfileExport {
  version: 1;
  profile: Omit<SavedVoiceProfile, 'audioBlob'> & {
    audioBase64: string;
  };
}

export interface VoiceCloneJobDiagnostic {
  spaceId?: string;
  spaceBaseUrl?: string;
  apiName?: string;
  eventId?: string;
  latencyMs?: number;
  elapsedMs?: number;
  detail?: string;
  errorDetail?: string;
}

export interface VoiceCloneJobItem {
  id: string;
  jobToken: string | null;
  modelId: VoiceCloningModelId;
  modelTitleAr: string;
  profileName: string | null;
  script: string;
  language: string;
  status: 'starting' | 'polling' | 'completed' | 'failed';
  statusMessageAr: string;
  audioUrl: string | null;
  createdAt: number;
  finishedAt: number | null;
  routeKey?: string | null;
  routeLabel?: string | null;
  spaceId?: string | null;
  audioDurationSec?: number | null;
  diagnostics?: VoiceCloneJobDiagnostic;
}
