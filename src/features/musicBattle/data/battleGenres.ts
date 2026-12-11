import type { BattleGenreDefinition } from '../types/battleTypes';

export const BATTLE_GENRES: readonly BattleGenreDefinition[] = [
  {
    id: 'all',
    labelEn: 'All Genres',
    labelAr: 'جميع الأنماط',
    accentHex: '#38bdf8',
    secondaryHex: '#7c4dff',
    lucideIcon: 'Disc3',
    subGenres: ['Mixed Charts', 'Cross-Genre', 'Global Hits'],
  },
  {
    id: 'hiphop_rap',
    labelEn: 'Hip-Hop & Rap',
    labelAr: 'هيب هوب وراب',
    accentHex: '#f59e0b',
    secondaryHex: '#ef4444',
    lucideIcon: 'Flame',
    subGenres: ['Boom Bap', 'Trap', 'Drill', 'Darija Rap', 'French Rap', 'Conscious Rap'],
  },
  {
    id: 'pop',
    labelEn: 'Pop & Mainstream',
    labelAr: 'بوب ومينستريم',
    accentHex: '#ec4899',
    secondaryHex: '#8b5cf6',
    lucideIcon: 'Sparkles',
    subGenres: ['Synth-Pop', 'Dance Pop', 'K-Pop', 'J-Pop', 'Indie Pop'],
  },
  {
    id: 'rock_alt',
    labelEn: 'Rock & Alternative',
    labelAr: 'روك وألترناتيف',
    accentHex: '#ef4444',
    secondaryHex: '#f97316',
    lucideIcon: 'Guitar',
    subGenres: ['Alternative', 'Classic Rock', 'Post-Punk', 'Indie Rock', 'Metal'],
  },
  {
    id: 'rnb_soul',
    labelEn: 'R&B & Soul',
    labelAr: 'آر أند بي وسول',
    accentHex: '#a855f7',
    secondaryHex: '#ec4899',
    lucideIcon: 'Mic2',
    subGenres: ['Contemporary R&B', 'Neo-Soul', 'Alt R&B', 'Classic Soul'],
  },
  {
    id: 'electronic',
    labelEn: 'Electronic & Club',
    labelAr: 'إلكترونيك وكلاب',
    accentHex: '#22d3ee',
    secondaryHex: '#6366f1',
    lucideIcon: 'Radio',
    subGenres: ['House', 'Techno', 'Synthwave', 'Drum & Bass', 'Lo-Fi Beats'],
  },
  {
    id: 'arab_oriental',
    labelEn: 'Arabic & Oriental',
    labelAr: 'عربي وشرقي',
    accentHex: '#10b981',
    secondaryHex: '#eab308',
    lucideIcon: 'Compass',
    subGenres: ['Tarab', 'Rai', 'Chaabi', 'Khaliji', 'Mahraganat', 'Levant Indie'],
  },
  {
    id: 'afrobeats',
    labelEn: 'Afrobeats & Amapiano',
    labelAr: 'أفروبيتس وأمابيانو',
    accentHex: '#f97316',
    secondaryHex: '#22c55e',
    lucideIcon: 'Globe',
    subGenres: ['Afrobeats', 'Amapiano', 'Afropop', 'Dancehall', 'Alte'],
  },
  {
    id: 'latin',
    labelEn: 'Latin & Urbano',
    labelAr: 'لاتيني وأوربانو',
    accentHex: '#fb7185',
    secondaryHex: '#fbbf24',
    lucideIcon: 'Music',
    subGenres: ['Reggaeton', 'Latin Trap', 'Baile Funk', 'Bachata', 'Salsa'],
  },
  {
    id: 'anime_ost',
    labelEn: 'Anime & Soundtracks',
    labelAr: 'أنمي وموسيقى تصويرية',
    accentHex: '#60a5fa',
    secondaryHex: '#f472b6',
    lucideIcon: 'Tv',
    subGenres: ['Anime Openings', 'Film Scores', 'Game OST', 'Orchestral'],
  },
] as const;

export function getBattleGenreById(id: string): BattleGenreDefinition {
  const normalized = id.trim().toLowerCase();
  const match = BATTLE_GENRES.find((genre) => genre.id === normalized);
  return match ?? BATTLE_GENRES[0];
}
