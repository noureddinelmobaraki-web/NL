export interface SubgenreRule {
  superGenre: string;
  subgenre: string;
  keywords: readonly string[];
}

export const SUBGENRE_LEXICON: readonly SubgenreRule[] = [
  {
    superGenre: 'hiphop_rap',
    subgenre: 'moroccan_rap',
    keywords: ['moroccan rap', 'rap marocain', 'darija rap', 'casablanca rap', 'moroccan hip hop'],
  },
  {
    superGenre: 'hiphop_rap',
    subgenre: 'egyptian_trap',
    keywords: ['egyptian rap', 'egyptian trap', 'mahraganat', 'shaabi trap'],
  },
  {
    superGenre: 'hiphop_rap',
    subgenre: 'uk_drill',
    keywords: ['uk drill', 'grime', 'uk rap', 'british hip hop'],
  },
  {
    superGenre: 'hiphop_rap',
    subgenre: 'french_rap',
    keywords: ['french rap', 'rap francais', 'rap fr', 'french hip hop'],
  },
  {
    superGenre: 'hiphop_rap',
    subgenre: 'trap_drill',
    keywords: ['trap', 'drill', 'boom bap', 'hip-hop', 'hip hop', 'rap', 'conscious hip hop'],
  },
  {
    superGenre: 'arab_oriental',
    subgenre: 'rai_chaabi',
    keywords: ['rai', 'chaabi', 'gnawa', 'maghreb', 'andalusi'],
  },
  {
    superGenre: 'arab_oriental',
    subgenre: 'khaliji',
    keywords: ['khaliji', 'khaleeji', 'gulf', 'saudi', 'emirati'],
  },
  {
    superGenre: 'arab_oriental',
    subgenre: 'pop_arabic',
    keywords: ['arabic pop', 'arab pop', 'tarab', 'levantine', 'egyptian pop', 'arabic'],
  },
  {
    superGenre: 'afrobeats',
    subgenre: 'amapiano',
    keywords: ['amapiano', 'afrobeats', 'afropop', 'afro-fusion', 'afrofusion', 'alte'],
  },
  {
    superGenre: 'latin',
    subgenre: 'reggaeton_urbano',
    keywords: ['reggaeton', 'latin trap', 'urbano latino', 'baile funk', 'funk carioca', 'corridos', 'bachata', 'salsa', 'latin'],
  },
  {
    superGenre: 'electronic',
    subgenre: 'house_techno',
    keywords: ['house', 'techno', 'edm', 'electronic', 'electro', 'drum and bass', 'trance', 'dubstep', 'dance'],
  },
  {
    superGenre: 'rnb_soul',
    subgenre: 'contemporary_rnb',
    keywords: ['r&b', 'rnb', 'soul', 'neo soul', 'neo-soul', 'funk', 'motown'],
  },
  {
    superGenre: 'rock_alt',
    subgenre: 'indie_alt',
    keywords: ['rock', 'alternative', 'indie', 'punk', 'metal', 'grunge', 'shoegaze', 'britpop'],
  },
  {
    superGenre: 'anime_ost',
    subgenre: 'anime_score',
    keywords: ['anime', 'soundtrack', 'ost', 'film score', 'video game', 'j-rock', 'vocaloid'],
  },
  {
    superGenre: 'pop',
    subgenre: 'kpop',
    keywords: ['k-pop', 'kpop', 'korean pop'],
  },
  {
    superGenre: 'pop',
    subgenre: 'jpop',
    keywords: ['j-pop', 'jpop', 'japanese pop'],
  },
  {
    superGenre: 'pop',
    subgenre: 'mainstream_pop',
    keywords: ['pop', 'synth-pop', 'dance pop', 'chanson', 'french pop'],
  },
];

export const MENA_COUNTRY_CODES = new Set([
  'MA', 'DZ', 'TN', 'LY', 'EG', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'PS', 'SY', 'IQ', 'YE', 'SD',
]);
