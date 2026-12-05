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
  | 'dia_1_6b';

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
  | 'speakerTags';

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
  createdAt: number;
  updatedAt: number;
}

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
  elapsedMs?: number;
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
  diagnostics?: VoiceCloneJobDiagnostic;
}
