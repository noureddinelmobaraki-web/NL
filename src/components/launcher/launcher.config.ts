// src/components/launcher/launcher.config.ts
// Data-driven config for the launcher (midnight default mode only).

export const LAUNCHER_ENABLED = true;

export type LauncherAction =
  | { kind: 'open'; handler: 'openMusic' | 'openMusicBattle' | 'openMovies' | 'openTv' | 'openAnime' | 'openCartoon' | 'openSharat' | 'openNoir' | 'openCommercials' | 'openXp' | 'openRetro' | 'openGames' | 'openAccounts' | 'openSub' | 'openTxtToAudio' | 'openBgRe' | 'openAiImages' | 'openPhotoLab' | 'openChat' | 'openVidEdit' | 'openAudioEdit' | 'openDesign' | 'openConverter' | 'openCall' | 'openAiVideo' | 'openVoiceCloning' | 'openAiMusic' | 'openAiStyleLab' }
  | { kind: 'auth' }
  | { kind: 'home' };

export type LeafItem = { id: string; label: string; icon: string; action: LauncherAction };
export type Branch = { id: string; label: string; icon: string; items: LeafItem[] };
export type Category =
  | { id: 'home'; kind: 'home'; label: 'Home'; tagline: 'Main Home'; icon: string }
  | { id: 'ent'; kind: 'two-level'; label: 'Entertainment'; tagline: 'Watch & Listen'; branches: Branch[] }
  | { id: 'nos'; kind: 'single'; label: 'Nostalgia'; tagline: 'The old web, remembered'; items: LeafItem[] };

export const LAUNCHER: Category[] = [
  {
    id: 'home',
    kind: 'home',
    label: 'Home',
    tagline: 'Main Home',
    icon: 'home',
  },
  {
    id: 'ent',
    kind: 'two-level',
    label: 'Entertainment',
    tagline: 'Watch & Listen',
    branches: [
      {
        id: 'listen',
        label: 'Listen',
        icon: 'headphones',
        items: [
          { id: 'music', label: 'NL Music', icon: 'music', action: { kind: 'open', handler: 'openMusic' } },
          { id: 'music-battle', label: 'Music Battle', icon: 'swords', action: { kind: 'open', handler: 'openMusicBattle' } },
        ],
      },
      {
        id: 'watch',
        label: 'Watch',
        icon: 'play',
        items: [
          { id: 'movies', label: 'Movies & Series', icon: 'film', action: { kind: 'open', handler: 'openMovies' } },
          { id: 'anime', label: 'Anime', icon: 'sparkles', action: { kind: 'open', handler: 'openAnime' } },
          { id: 'cartoon', label: 'Cartoon', icon: 'tv', action: { kind: 'open', handler: 'openCartoon' } },
          { id: 'sharat', label: 'Sharat', icon: 'disc-3', action: { kind: 'open', handler: 'openSharat' } },
          { id: 'tv', label: 'NL TV', icon: 'tv', action: { kind: 'open', handler: 'openTv' } },
        ],
      },
      {
        id: 'play',
        label: 'Play',
        icon: 'gamepad-2',
        items: [
          { id: 'games', label: 'Games', icon: 'gamepad-2', action: { kind: 'open', handler: 'openGames' } },
        ],
      },
      {
        id: 'tools',
        label: 'Tools',
        icon: 'wrench',
        items: [
          { id: 'sub', label: 'Sub', icon: 'captions', action: { kind: 'open', handler: 'openSub' } },
          { id: 'txt-to-audio', label: 'Txt to Audio', icon: 'audio-waveform', action: { kind: 'open', handler: 'openTxtToAudio' } },
          { id: 'bg-re', label: 'BG RE', icon: 'scissors', action: { kind: 'open', handler: 'openBgRe' } },
          { id: 'ai-images', label: 'AI Images', icon: 'image-plus', action: { kind: 'open', handler: 'openAiImages' } },
          { id: 'photo-lab', label: 'PhotoLab', icon: 'layers', action: { kind: 'open', handler: 'openPhotoLab' } },
          { id: 'chat', label: 'Chat', icon: 'message-square', action: { kind: 'open', handler: 'openChat' } },
          { id: 'vid-edit', label: 'Vid Edit', icon: 'clapperboard', action: { kind: 'open', handler: 'openVidEdit' } },
          { id: 'audio-edit', label: 'Audio Edit', icon: 'sliders-horizontal', action: { kind: 'open', handler: 'openAudioEdit' } },
          { id: 'design', label: 'Design', icon: 'layout-template', action: { kind: 'open', handler: 'openDesign' } },
          { id: 'converter', label: 'Converter', icon: 'arrow-left-right', action: { kind: 'open', handler: 'openConverter' } },
          { id: 'call', label: 'Call', icon: 'phone', action: { kind: 'open', handler: 'openCall' } },
          { id: 'ai-video', label: 'AI Video', icon: 'video', action: { kind: 'open', handler: 'openAiVideo' } },
          { id: 'voice-cloning', label: 'Voice Cloning', icon: 'mic', action: { kind: 'open', handler: 'openVoiceCloning' } },
          { id: 'ai-music', label: 'AI Music', icon: 'music', action: { kind: 'open', handler: 'openAiMusic' } },
          { id: 'ai-style-lab', label: 'AI Style Lab', icon: 'sparkles', action: { kind: 'open', handler: 'openAiStyleLab' } },
        ],
      },
    ],
  },
  {
    id: 'nos',
    kind: 'single',
    label: 'Nostalgia',
    tagline: 'The old web, remembered',
    items: [
      { id: 'xp', label: 'Windows XP', icon: 'monitor', action: { kind: 'open', handler: 'openXp' } },
      { id: 'retro', label: 'Retro', icon: 'joystick', action: { kind: 'open', handler: 'openRetro' } },
      { id: 'noir', label: 'Classic Noir & B&W', icon: 'film', action: { kind: 'open', handler: 'openNoir' } },
      { id: 'commercials', label: 'Vintage Ads & TV', icon: 'tv', action: { kind: 'open', handler: 'openCommercials' } },
    ],
  },
];
