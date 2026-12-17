import { CRAFT_SUITE_APPS } from '../../craftSuite/craftSuiteRegistry';

const CRAFT_ORB_TO_PAGE: Record<string, string> = Object.fromEntries(
  CRAFT_SUITE_APPS.map((app) => [app.orbId, app.pageId]),
);

const CRAFT_ALIAS_TO_ORB: Record<string, string> = Object.fromEntries(
  CRAFT_SUITE_APPS.flatMap((app) => [
    [app.slug, app.orbId],
    [app.craftSlug, app.orbId],
  ]),
);

export const ORB_ID_TO_PAGE_ID: Record<string, string> = {
  movies: 'movies',
  anime: 'anime',
  cartoon: 'cartoon',
  sharat: 'sharat',
  tv: 'tv',
  noir: 'noir',
  commercials: 'commercials',
  music: 'music',
  'music-battle': 'musicBattle',
  radio: 'radio',
  'og-albums': 'liquidAlbums',
  audiobooks: 'liquidAudiobooks',
  books: 'liquidBooks',
  quran: 'quran',
  poetry: 'poetry',
  manga: 'manga',
  magazines: 'magazines',
  'photos-museums': 'artPhotos',
  games: 'games',
  sub: 'sub',
  'txt-to-audio': 'txtToAudio',
  'ai-images': 'aiImages',
  'photo-lab': 'photoLab',
  chat: 'chat',
  call: 'call',
  'ai-video': 'aiVideo',
  'voice-cloning': 'voiceCloning',
  'vocal-remover': 'vocalRemover',
  'ai-music': 'aiMusic',
  'ai-style-lab': 'aiStyleLab',
  converter: 'converter',
  'bg-re': 'bgRe',
  ...CRAFT_ORB_TO_PAGE,
  xp: 'xp',
  retro: 'retro',
  earth: 'earth',
  room: 'room',
};

export const PAGE_ID_TO_ORB_ID: Record<string, string> = Object.fromEntries(
  Object.entries(ORB_ID_TO_PAGE_ID).map(([orbId, pageId]) => [pageId, orbId]),
);

const ROUTE_ALIAS_TO_ORB_ID: Record<string, string> = {
  ...PAGE_ID_TO_ORB_ID,
  ...CRAFT_ALIAS_TO_ORB,
  cinema: 'movies',
  art: 'photos-museums',
  albums: 'og-albums',
  audiobooks: 'audiobooks',
  books: 'books',
  'txt-to-audio': 'txt-to-audio',
  'bg-re': 'bg-re',
  'ai-images': 'ai-images',
  'photo-lab': 'photo-lab',
  'vid-edit': 'video-lab',
  'audio-edit': 'audio-lab',
  design: 'design-lab',
  'ai-video': 'ai-video',
  'voice-cloning': 'voice-cloning',
  'vocal-remover': 'vocal-remover',
  vocalremover: 'vocal-remover',
  'stem-lab': 'vocal-remover',
  'audio-enhance': 'vocal-remover',
  'ai-music': 'ai-music',
  'ai-style-lab': 'ai-style-lab',
  'music-battle': 'music-battle',
};

const LIQUID_MODE_TO_ORB_ID: Record<string, string> = {
  sun: 'og-albums',
  audiobooks: 'audiobooks',
  books: 'books',
};

export function isPageBlockedByHiddenOrbs(
  pageId: string | null | undefined,
  hiddenSolarOrbs: readonly string[],
  options?: { liquidGlassMode?: string | null },
): boolean {
  if (!pageId || !hiddenSolarOrbs.length) return false;
  if (pageId === 'liquidGlass') {
    const modeOrbId = options?.liquidGlassMode
      ? LIQUID_MODE_TO_ORB_ID[options.liquidGlassMode]
      : undefined;
    return Boolean(modeOrbId && hiddenSolarOrbs.includes(modeOrbId));
  }
  const orbId = ROUTE_ALIAS_TO_ORB_ID[pageId] ?? (ORB_ID_TO_PAGE_ID[pageId] ? pageId : undefined);
  return Boolean(orbId && hiddenSolarOrbs.includes(orbId));
}
