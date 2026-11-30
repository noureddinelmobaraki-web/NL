// src/components/launcher/launcher.config.ts
// Data-driven config for the launcher.

export const LAUNCHER_ENABLED = true;

export type LauncherAction =
  | { kind: 'open'; handler: 'openMusic' | 'openMovies' | 'openTv' | 'openAnime' | 'openCartoon' | 'openSharat' | 'openNoir' | 'openCommercials' | 'openXp' | 'openRetro' | 'openGames' | 'openAccounts' | 'openSub' | 'openTxtToAudio' | 'openBgRe' | 'openAiImages' | 'openChat' | 'openVidEdit' | 'openDesign' | 'openConverter' | 'openCall' }
  | { kind: 'auth' }                       // openAuthModal
  | { kind: 'me'; theme?: 'light' | 'dark' | 'midnight' | 'bit' | 'lite' };

export type LeafItem = { id: string; label: string; icon: string; action: LauncherAction };
export type Branch = { id: string; label: string; icon: string; items: LeafItem[] };
export type Category =
  | { id: 'me'; kind: 'me'; label: 'Me!!'; tagline: 'Get to know me'; icon: string }
  | { id: 'ent'; kind: 'two-level'; label: 'Entertainment'; tagline: 'Watch & Listen'; branches: Branch[] }
  | { id: 'nos'; kind: 'single'; label: 'Nostalgia'; tagline: 'The old web, remembered'; items: LeafItem[] };

export const LAUNCHER: Category[] = [
  { 
    id: 'me', 
    kind: 'me', 
    label: 'Me!!', 
    tagline: 'Get to know me', 
    icon: 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/ME_520x520.webp' 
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
        ] 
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
        ] 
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
          { id: 'chat', label: 'Chat', icon: 'message-square', action: { kind: 'open', handler: 'openChat' } },
          { id: 'vid-edit', label: 'Vid Edit', icon: 'clapperboard', action: { kind: 'open', handler: 'openVidEdit' } },
          { id: 'design', label: 'Design', icon: 'layout-template', action: { kind: 'open', handler: 'openDesign' } },
          { id: 'converter', label: 'Converter', icon: 'arrow-left-right', action: { kind: 'open', handler: 'openConverter' } },
          { id: 'call', label: 'Call', icon: 'phone', action: { kind: 'open', handler: 'openCall' } },
        ],
      },
    ] 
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
    ] 
  },
];

export const MODES: { id: 'light' | 'dark' | 'bit' | 'lite'; label: string; color: string }[] = [
  { id: 'light', label: 'Light', color: '#f3f4f6' },
  { id: 'dark', label: 'Dark', color: '#1f2937' },
  { id: 'bit', label: 'Bit', color: '#f59e0b' },
  { id: 'lite', label: 'Lite', color: '#10b981' },
];
