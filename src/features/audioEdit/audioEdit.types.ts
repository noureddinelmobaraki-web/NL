/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * NL Audio Edit Studio (`/NL/audio-edit`) — Core Type Definitions & Studio Presets.
 */

export type AudioEditMode = 'trim' | 'speed' | 'pitch' | 'fx' | 'aiLab' | 'export';

export type FadeCurveType = 'linear' | 'exponential' | 'scurve';

export type ReverbRoomType = 'room' | 'studio' | 'hall' | 'cathedral' | 'plate';

export type AudioExportFormat = 'wav16' | 'wav24' | 'mp3' | 'm4a' | 'webm' | 'flac';

export interface AudioSelectionRange {
  startSec: number;
  endSec: number;
}

export interface AudioMarker {
  id: string;
  timeSec: number;
  label: string;
}

export interface TrimFadeSettings {
  fadeInSec: number;
  fadeOutSec: number;
  fadeCurve: FadeCurveType;
  snapToZeroCrossing: boolean;
  autoSilenceThresholdDb: number; // -60..-15
  autoSilenceMinDurationSec: number; // 0.1..3.0
}

export interface SpeedStretchSettings {
  rate: number; // 0.25..4.0
  preservePitch: boolean;
  applyToSelectionOnly: boolean;
}

export interface PitchTimbreSettings {
  semitones: number; // -12..+12
  cents: number; // -100..+100
  octave: -1 | 0 | 1;
  formantShift: number; // -100..+100 (%)
  warmth: number; // 0..100
  airPresence: number; // 0..100
  subBass: number; // 0..100
  deEsser: number; // 0..100
  activeVoicePresetId: string | null;
}

export const EQ_BAND_FREQUENCIES = [
  32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export interface FxRackSettings {
  // 10-Band Parametric EQ
  eqEnabled: boolean;
  eqBands: number[]; // length 10, each -12..+12 dB
  eqPresetId: string | null;

  // Studio Reverb
  reverbEnabled: boolean;
  reverbRoom: ReverbRoomType;
  reverbDecaySec: number; // 0.4..8.0
  reverbPreDelayMs: number; // 0..120
  reverbDamping: number; // 0..100
  reverbMix: number; // 0..100

  // Stereo / Ping-Pong Delay
  delayEnabled: boolean;
  delayTimeMs: number; // 40..1200
  delayFeedback: number; // 0..85 (%)
  delayMix: number; // 0..100
  delayPingPong: boolean;

  // Compressor & Limiter
  compressorEnabled: boolean;
  compThresholdDb: number; // -50..0
  compRatio: number; // 1..20
  compAttackMs: number; // 1..100
  compReleaseMs: number; // 30..1000
  compMakeupDb: number; // 0..18
  limiterEnabled: boolean;

  // Distortion / Lo-Fi / Bitcrusher
  distortionEnabled: boolean;
  distortionDrive: number; // 0..100
  bitcrushDepth: number; // 4..16 (16 = clean)
  lofiFilter: boolean;

  // Spatial / Modulation
  chorusEnabled: boolean;
  chorusDepth: number; // 0..100
  phaserEnabled: boolean;
  phaserRateHz: number; // 0.1..5.0
  spatial8dEnabled: boolean;
  spatial8dSpeedHz: number; // 0.08..0.6
  stereoWidth: number; // 0..200 (100 = normal, 0 = mono, 200 = ultra wide)
  pan: number; // -100..+100

  // Cleanup & Loudness
  hpfEnabled: boolean;
  hpfFreqHz: number; // 20..300
  lpfEnabled: boolean;
  lpfFreqHz: number; // 2000..20000
  noiseGateEnabled: boolean;
  noiseGateThresholdDb: number; // -70..-20
  normalizeTarget: 'none' | 'peak' | 'lufs';

  // Active Master Combo Preset
  activeComboPresetId: string | null;
}

export interface AudioExportOptions {
  format: AudioExportFormat;
  mp3BitrateKbps: 128 | 192 | 256 | 320;
  sampleRate: 44100 | 48000;
  channels: 'stereo' | 'mono';
  range: 'full' | 'selection';
  normalize: boolean;
  filename: string;
}

export interface AudioEditParams {
  trim: TrimFadeSettings;
  speed: SpeedStretchSettings;
  pitch: PitchTimbreSettings;
  fx: FxRackSettings;
  masterGainDb: number; // -24..+12
}

export interface AudioSourceMeta {
  name: string;
  sizeBytes: number;
  mimeType: string;
  isVideoSource: boolean;
  originalSampleRate: number;
  originalChannels: number;
  originalDurationSec: number;
}

export interface VoiceCharacterPreset {
  id: string;
  label: string;
  description: string;
  patch: Partial<PitchTimbreSettings>;
}

export interface EqPreset {
  id: string;
  label: string;
  bands: number[];
}

export interface MasterComboPreset {
  id: string;
  label: string;
  description: string;
  speed?: Partial<SpeedStretchSettings>;
  pitch?: Partial<PitchTimbreSettings>;
  fx: Partial<FxRackSettings>;
}

export type AudioCloudPhase =
  | 'idle'
  | 'uploading'
  | 'queued'
  | 'rendering'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AudioCloudJobState {
  jobId: string | null;
  state: AudioCloudPhase;
  progress: number;
  stageLabel: string;
  liveStageDetail: string | null;
  elapsedSec: number;
  isCancelling: boolean;
  isReconnecting: boolean;
  downloadUrl: string | null;
  streamUrl: string | null;
  filename: string | null;
  sizeMb: number;
  error: string | null;
  adminDiagnostic: string | null;
  githubRunId: string | null;
}

export const VOICE_CHARACTER_PRESETS: ReadonlyArray<VoiceCharacterPreset> = [
  {
    id: 'deep-cinematic',
    label: 'صوت عميق سينمائي',
    description: 'نبرة رخيمة وحضور دافئ',
    patch: { semitones: -3, cents: 0, octave: 0, formantShift: -28, warmth: 42, subBass: 35, airPresence: 18, deEsser: 25 },
  },
  {
    id: 'radio-podcast',
    label: 'إذاعي دافئ (Podcast)',
    description: 'وضوح إذاعي وحضور متوازن',
    patch: { semitones: 0, cents: 0, octave: 0, formantShift: -8, warmth: 36, subBass: 24, airPresence: 32, deEsser: 40 },
  },
  {
    id: 'studio-bright',
    label: 'استوديو ناصع',
    description: 'بريق عالي ونظافة صوتية',
    patch: { semitones: 0, cents: 0, octave: 0, formantShift: 6, warmth: 12, subBass: 8, airPresence: 58, deEsser: 35 },
  },
  {
    id: 'feminine-soft',
    label: 'أنثوي ناعم',
    description: 'رفع الطبقة وتنعيم الخامة',
    patch: { semitones: 4, cents: 0, octave: 0, formantShift: 34, warmth: 18, subBass: 0, airPresence: 38, deEsser: 30 },
  },
  {
    id: 'masculine-bold',
    label: 'رجولي جهوري',
    description: 'قوة وثقل صوتي واضح',
    patch: { semitones: -4, cents: 0, octave: 0, formantShift: -34, warmth: 45, subBass: 38, airPresence: 15, deEsser: 20 },
  },
  {
    id: 'chipmunk',
    label: 'سنجاب (Chipmunk)',
    description: 'طبقة مرحة مرتفعة جداً',
    patch: { semitones: 8, cents: 0, octave: 0, formantShift: 62, warmth: 5, subBass: 0, airPresence: 30, deEsser: 15 },
  },
  {
    id: 'giant-monster',
    label: 'عملاق (Monster)',
    description: 'طبقة ضخمة منخفضة جداً',
    patch: { semitones: -7, cents: 0, octave: 0, formantShift: -68, warmth: 65, subBass: 75, airPresence: 0, deEsser: 10 },
  },
  {
    id: 'robotic',
    label: 'روبوتي رقمي',
    description: 'خامة معدنية مستقبلية',
    patch: { semitones: 0, cents: 24, octave: 0, formantShift: 48, warmth: 55, subBass: 15, airPresence: 72, deEsser: 0 },
  },
  {
    id: 'vintage-radio',
    label: 'راديو قديم (Vintage)',
    description: 'طابع كلاسيكي دافئ ومضغوط',
    patch: { semitones: 0, cents: 0, octave: 0, formantShift: 22, warmth: 70, subBass: 0, airPresence: 10, deEsser: 50 },
  },
];

export const EQ_PRESETS: ReadonlyArray<EqPreset> = [
  { id: 'flat', label: 'مسطح (Flat)', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass-boost', label: 'تضخيم البيس', bands: [6, 5.5, 4, 1.5, 0, 0, 0.5, 1, 1.5, 1] },
  { id: 'vocal-clarity', label: 'وضوح الصوت البشري', bands: [-3, -2, -1, 0, 1.5, 3, 4, 3.5, 2, 1] },
  { id: 'podcast', label: 'بودكاست إذاعي', bands: [-4, -1, 2, 1, -1.5, 1, 2.5, 3.5, 2, 0.5] },
  { id: 'cinema', label: 'سينمائي فخم', bands: [4.5, 3.5, 1.5, -1, -0.5, 0.5, 2, 3, 3.5, 2.5] },
  { id: 'telephone', label: 'هاتف كلاسيكي', bands: [-12, -12, -10, -4, 3, 5, 4, -6, -12, -12] },
  { id: 'lofi', label: 'لو-فاي دافئ', bands: [2, 3, 2.5, 1.5, 0, -1, -3, -6, -9, -11] },
  { id: 'bright', label: 'ناصع ومشرق', bands: [-1, 0, 0, 0, 0.5, 1.5, 3, 4.5, 5.5, 5] },
];

export const MASTER_COMBO_PRESETS: ReadonlyArray<MasterComboPreset> = [
  {
    id: 'slowed-reverb',
    label: 'Slowed + Reverb',
    description: 'إبطاء حالم 0.85x مع صدى قاعة واسعة',
    speed: { rate: 0.85, preservePitch: false },
    fx: {
      reverbEnabled: true,
      reverbRoom: 'hall',
      reverbDecaySec: 4.2,
      reverbPreDelayMs: 28,
      reverbDamping: 42,
      reverbMix: 42,
      eqEnabled: true,
      eqBands: [2.5, 2, 1, 0, -0.5, 0, 0.5, 1, -1, -2],
      eqPresetId: null,
      stereoWidth: 132,
      limiterEnabled: true,
    },
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    description: 'تسريع حيوي 1.25x مع طبقة مرتفعة مشرقة',
    speed: { rate: 1.25, preservePitch: false },
    pitch: { semitones: 0, airPresence: 34 },
    fx: {
      eqEnabled: true,
      eqBands: [2, 1.5, 0.5, 0, 0, 1, 2.5, 3.5, 4, 3],
      eqPresetId: 'bright',
      compressorEnabled: true,
      compThresholdDb: -16,
      compRatio: 3.5,
      limiterEnabled: true,
    },
  },
  {
    id: 'podcast-master',
    label: 'Podcast Master',
    description: 'فلتر ضوضاء + كومبريسور + وضوح إذاعي -14 LUFS',
    fx: {
      hpfEnabled: true,
      hpfFreqHz: 85,
      noiseGateEnabled: true,
      noiseGateThresholdDb: -48,
      eqEnabled: true,
      eqBands: [-4, -1, 2, 1, -1.5, 1, 2.5, 3.5, 2, 0.5],
      eqPresetId: 'podcast',
      compressorEnabled: true,
      compThresholdDb: -20,
      compRatio: 4,
      compAttackMs: 12,
      compReleaseMs: 180,
      compMakeupDb: 4,
      limiterEnabled: true,
      normalizeTarget: 'lufs',
    },
  },
  {
    id: 'spatial-8d',
    label: '8D Spatial',
    description: 'دوران مكاني محيطي 360° مع صدى ستوديو',
    fx: {
      spatial8dEnabled: true,
      spatial8dSpeedHz: 0.16,
      stereoWidth: 165,
      reverbEnabled: true,
      reverbRoom: 'studio',
      reverbDecaySec: 2.2,
      reverbMix: 28,
      limiterEnabled: true,
    },
  },
  {
    id: 'lofi-chill',
    label: 'Lo-Fi Chill',
    description: 'دفء تناظري وفلتر فينيل مريح',
    fx: {
      eqEnabled: true,
      eqBands: [2, 3, 2.5, 1.5, 0, -1, -3, -6, -9, -11],
      eqPresetId: 'lofi',
      distortionEnabled: true,
      distortionDrive: 18,
      bitcrushDepth: 11,
      lofiFilter: true,
      lpfEnabled: true,
      lpfFreqHz: 6800,
      reverbEnabled: true,
      reverbRoom: 'room',
      reverbDecaySec: 1.8,
      reverbMix: 22,
    },
  },
  {
    id: 'bass-boosted',
    label: 'Bass Boosted',
    description: 'تضخيم بيس عميق محمي بمحدد قمم احترافي',
    fx: {
      eqEnabled: true,
      eqBands: [6.5, 6, 4.5, 1.5, 0, 0, 0.5, 1.5, 2, 1],
      eqPresetId: 'bass-boost',
      compressorEnabled: true,
      compThresholdDb: -14,
      compRatio: 4,
      compMakeupDb: 2,
      limiterEnabled: true,
    },
  },
];

export function createDefaultAudioEditParams(): AudioEditParams {
  return {
    trim: {
      fadeInSec: 0,
      fadeOutSec: 0,
      fadeCurve: 'scurve',
      snapToZeroCrossing: true,
      autoSilenceThresholdDb: -40,
      autoSilenceMinDurationSec: 0.45,
    },
    speed: {
      rate: 1,
      preservePitch: true,
      applyToSelectionOnly: false,
    },
    pitch: {
      semitones: 0,
      cents: 0,
      octave: 0,
      formantShift: 0,
      warmth: 0,
      airPresence: 0,
      subBass: 0,
      deEsser: 0,
      activeVoicePresetId: null,
    },
    fx: {
      eqEnabled: false,
      eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      eqPresetId: 'flat',
      reverbEnabled: false,
      reverbRoom: 'studio',
      reverbDecaySec: 2.2,
      reverbPreDelayMs: 18,
      reverbDamping: 35,
      reverbMix: 28,
      delayEnabled: false,
      delayTimeMs: 320,
      delayFeedback: 35,
      delayMix: 24,
      delayPingPong: true,
      compressorEnabled: false,
      compThresholdDb: -18,
      compRatio: 3.5,
      compAttackMs: 15,
      compReleaseMs: 200,
      compMakeupDb: 2,
      limiterEnabled: true,
      distortionEnabled: false,
      distortionDrive: 24,
      bitcrushDepth: 16,
      lofiFilter: false,
      chorusEnabled: false,
      chorusDepth: 40,
      phaserEnabled: false,
      phaserRateHz: 0.6,
      spatial8dEnabled: false,
      spatial8dSpeedHz: 0.16,
      stereoWidth: 100,
      pan: 0,
      hpfEnabled: false,
      hpfFreqHz: 80,
      lpfEnabled: false,
      lpfFreqHz: 18000,
      noiseGateEnabled: false,
      noiseGateThresholdDb: -50,
      normalizeTarget: 'none',
      activeComboPresetId: null,
    },
    masterGainDb: 0,
  };
}

export function createDefaultExportOptions(baseName = 'NL_Audio_Master'): AudioExportOptions {
  return {
    format: 'mp3',
    mp3BitrateKbps: 320,
    sampleRate: 48000,
    channels: 'stereo',
    range: 'full',
    normalize: false,
    filename: baseName,
  };
}

export function isModeModified(params: AudioEditParams, mode: AudioEditMode): boolean {
  switch (mode) {
    case 'trim':
      return params.trim.fadeInSec > 0.001 || params.trim.fadeOutSec > 0.001;
    case 'speed':
      return Math.abs(params.speed.rate - 1) > 0.005;
    case 'pitch':
      return (
        params.pitch.semitones !== 0 ||
        Math.abs(params.pitch.cents) > 0.5 ||
        params.pitch.octave !== 0 ||
        Math.abs(params.pitch.formantShift) > 0.5 ||
        params.pitch.warmth > 0.5 ||
        params.pitch.airPresence > 0.5 ||
        params.pitch.subBass > 0.5 ||
        params.pitch.deEsser > 0.5
      );
    case 'fx': {
      const f = params.fx;
      const hasEq = f.eqEnabled && f.eqBands.some((b) => Math.abs(b) > 0.05);
      return (
        hasEq ||
        f.reverbEnabled ||
        f.delayEnabled ||
        f.compressorEnabled ||
        f.distortionEnabled ||
        f.chorusEnabled ||
        f.phaserEnabled ||
        f.spatial8dEnabled ||
        f.hpfEnabled ||
        f.lpfEnabled ||
        f.noiseGateEnabled ||
        f.normalizeTarget !== 'none' ||
        Math.abs(f.stereoWidth - 100) > 1 ||
        Math.abs(f.pan) > 1 ||
        Math.abs(params.masterGainDb) > 0.1
      );
    }
    case 'aiLab':
    case 'export':
      return false;
  }
}

export function getTotalPitchSemitones(pitch: PitchTimbreSettings): number {
  return pitch.semitones + pitch.octave * 12 + pitch.cents / 100;
}

export function semitonesToRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}
