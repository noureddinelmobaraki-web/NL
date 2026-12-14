import { normalizeArtistName } from '../selection/normalizeArtistName';

export const JUNK_CHANNEL_OR_COMPILATION_RE =
  /\b(umusic|various\s+artists|top\s+hits|karaoke|instrumental\s+version|lofi\s+beat|lo-fi\s+beat|8d\s+audio|nightcore|kids\s+bop|ringtone|compilation|tribute\s+band|sped\s+up|slowed\s+\+\s+reverb)\b/i;

export const COUNTRY_GENRE_ARTIST_SEEDS: Record<string, Partial<Record<string, readonly string[]>>> = {
  MA: {
    all: [
      'ElGrandeToto',
      'Dizzy DROS',
      'Draganov',
      'Saad Lamjarred',
      'Manal',
      'Zouhair Bahaoui',
      'Inkonnu',
      'Nass El Ghiwane',
      'Dystinct',
      'Fnaire',
      'Stormy',
      'Tagne',
      'Asma Lmnawar',
      'Hatim Ammor',
      'Hamid El Kasri',
      'Hindi Zahra',
      'Oum',
      'Douzi',
      'Abdelhadi Belkhayat',
      'Najat Aatabou',
      'Jil Jilala',
      'Hoba Hoba Spirit',
      'Lartiste',
      'Faouzia',
    ],
    hiphop_rap: [
      'ElGrandeToto',
      'Dizzy DROS',
      'Draganov',
      'Stormy',
      'Tagne',
      'Lmorphine',
      'Madd',
      'Inkonnu',
      'Shobee',
      'Dollypran',
      'Pause Flow',
      '7liwa',
      'SmallX',
      'Small X',
      'Figoshin',
      'Snor',
      'Khtek',
      'Lbenj',
      'Lferda',
      'Don Bigg',
      'Muslim',
      '7ari',
      'Komy',
      'Tflow',
      'Bo9al',
      'Vargas',
      'Moro',
      'Shayfeen',
      'H-Kayne',
      'Mobydick',
      'Kouz1',
      'Iguidr',
      'Mons',
      'Diib',
    ],
    pop: [
      'Saad Lamjarred',
      'Manal',
      'Zouhair Bahaoui',
      'Hatim Ammor',
      'Hatem Ammor',
      'Salma Rachid',
      'Douzi',
      'Asma Lmnawar',
      'Aminux',
      'Rym Fikri',
      'Lartiste',
      'Dystinct',
      'Faouzia',
      'Fnaire',
      'Kouz1',
      'Ihab Amir',
      'Dounia Batma',
      'Ahmed Chawki',
      'RedOne',
      'Zakaria Ghafouli',
      'Nora Fatehi',
      'Jaylann',
      'Faycel Sghir',
      'Aymane Serhani',
      'Cheb Younes',
      'Cravata',
      'Hajib',
    ],
    arab_oriental: [
      'Saad Lamjarred',
      'Manal',
      'Dystinct',
      'Fnaire',
      'Zouhair Bahaoui',
      'Asma Lmnawar',
      'Hatim Ammor',
      'Douzi',
      'Nass El Ghiwane',
      'Jil Jilala',
      'Lemchaheb',
      'Abdelhadi Belkhayat',
      'Abdelwahab Doukkali',
      'Naïma Samih',
      'Latifa Raafat',
      'Mohamed Rouicha',
      'Najat Aatabou',
      'Abdelaziz Stati',
      'Daoudi',
      'Senhaji',
      'Jedwane',
      'Hamid El Kasri',
      'Maalem Mahmoud Guinea',
      'Majid Bekkas',
      'Oudaden',
      'Izenzaren',
      'Fatima Tabaamrant',
      'Hindi Zahra',
      'Oum',
      'Aymane Serhani',
      'Cheb Mimoun El Oujdi',
      'Kamal El Oujdi',
    ],
    rock_alt: [
      'Hoba Hoba Spirit',
      'Bab L\' Bluz',
      'Hindi Zahra',
      'Oum',
      'Darga',
      'Haoussa',
      'Betweenatna',
      'Ribab Fusion',
      'Jbara',
      'Gnawa Diffusion',
      'Nabyla Maan',
      'Jubantouja',
    ],
    rnb_soul: ['Manal', 'Dystinct', 'Kouz1', 'Faouzia', 'Hindi Zahra', 'Lartiste', 'Stormy', 'Oum', 'Rym Fikri'],
    electronic: ['Amine K', 'Daox', 'Mr. ID', 'Issam', 'Dystinct', 'Nassi', 'Polyswitch', 'Ahmed Sosso'],
  },
  EG: {
    all: ['Wegz', 'Amr Diab', 'Marwan Pablo', 'Tamer Hosny', 'Cairokee', 'Abyusif', 'Sherine', 'Afroto', 'Ruby'],
    hiphop_rap: ['Wegz', 'Marwan Pablo', 'Abyusif', 'Marwan Moussa', 'Afroto', 'Lege-Cy', 'Shahyn', 'Arsenik', 'Mousv'],
    arab_oriental: ['Amr Diab', 'Tamer Hosny', 'Sherine', 'Mohamed Hamaki', 'Ahmed Saad', 'Cairokee', 'Hamza Namira'],
    pop: ['Amr Diab', 'Tamer Hosny', 'Cairokee', 'Mohamed Hamaki', 'Ruby', 'Ahmed Saad', 'TUL8TE', 'Wegz'],
  },
  SA: {
    all: ['Abdul Majeed Abdullah', 'Mohammed Abdu', 'Rashed Al Majed', 'Majid Al Mohandis', 'Rabeh Saqer', 'Ayed', 'Dalia Mubarak', 'Klash'],
    hiphop_rap: ['Klash', 'Dyler', 'G-Breezy', 'Bader', 'Slow Moe', 'Lil Eazy'],
    arab_oriental: ['Abdul Majeed Abdullah', 'Mohammed Abdu', 'Rashed Al Majed', 'Majid Al Mohandis', 'Rabeh Saqer', 'Ayed'],
    pop: ['Ayed', 'Dalia Mubarak', 'Zena Emad', 'Abdul Majeed Abdullah', 'Rashed Al Majed', 'Assala'],
  },
  DZ: {
    all: ['Soolking', 'Cheb Khaled', 'Tif', 'Cheb Mami', 'Djalil Palermo', 'Fianso', 'Souad Massi', 'Cheb Bilal'],
    hiphop_rap: ['Soolking', 'Rim\'K', 'Fianso', 'Lacrim', 'Tif', 'Flenn', 'Diaz', 'Flouz'],
    arab_oriental: ['Cheb Khaled', 'Cheb Mami', 'Cheb Hasni', 'Cheb Bilal', 'Djalil Palermo', 'Soolking', 'Souad Massi'],
    pop: ['Soolking', 'Tif', 'Cheb Khaled', 'Djalil Palermo', 'Souad Massi', 'Cheb Mami'],
  },
  TN: {
    all: ['Balti', 'Samara', 'Sanfara', 'A.L.A', 'Saber Rebai', 'Emel Mathlouthi', 'Latifa', 'Nordou'],
    hiphop_rap: ['Balti', 'Samara', 'Sanfara', 'Kafon', 'A.L.A', 'Kaso', 'Nordou'],
    arab_oriental: ['Saber Rebai', 'Latifa', 'Lotfi Bouchnak', 'Emel Mathlouthi', 'Balti'],
    pop: ['Balti', 'Saber Rebai', 'Emel Mathlouthi', 'Nordou', 'Samara'],
  },
  LB: {
    all: ['Fairuz', 'Nancy Ajram', 'Elissa', 'Wael Kfoury', 'Ragheb Alama', 'Nassif Zeytoun', 'Mashrou\' Leila'],
    arab_oriental: ['Fairuz', 'Nancy Ajram', 'Elissa', 'Wael Kfoury', 'Ragheb Alama', 'Marcel Khalife'],
    pop: ['Nancy Ajram', 'Elissa', 'Wael Kfoury', 'Nassif Zeytoun', 'Myriam Fares', 'Maya Diab'],
    hiphop_rap: ['El Rass', 'The Synaptik', 'Bu Nasser Touffar', 'Chyno'],
  },
  FR: {
    all: ['Ninho', 'Jul', 'PNL', 'Damso', 'SCH', 'Aya Nakamura', 'Gims', 'Stromae', 'Angèle', 'Tiakola', 'Booba', 'Daft Punk'],
    hiphop_rap: ['Ninho', 'Jul', 'PNL', 'Damso', 'SCH', 'Booba', 'Gazo', 'Tiakola', 'Niska', 'Orelsan', 'Nekfeu', 'Hamza'],
    pop: ['Stromae', 'Aya Nakamura', 'Indila', 'Angèle', 'Gims', 'Vianney', 'Louane', 'Zaho de Sagazan'],
    electronic: ['Daft Punk', 'Justice', 'DJ Snake', 'David Guetta', 'Gesaffelstein', 'Kavinsky', 'Madeon', 'Polo & Pan'],
  },
  US: {
    all: ['Kendrick Lamar', 'Drake', 'Travis Scott', 'Future', 'J. Cole', 'SZA', 'The Weeknd', 'Tyler, The Creator', 'Taylor Swift', 'Billie Eilish'],
    hiphop_rap: ['Kendrick Lamar', 'Drake', 'Travis Scott', 'Future', 'J. Cole', 'Tyler, The Creator', 'Metro Boomin', 'Playboi Carti', '21 Savage', 'Eminem'],
    pop: ['Taylor Swift', 'Billie Eilish', 'Sabrina Carpenter', 'Chappell Roan', 'Bruno Mars', 'Ariana Grande', 'Olivia Rodrigo', 'Lady Gaga'],
    rnb_soul: ['SZA', 'Frank Ocean', 'The Weeknd', 'Brent Faiyaz', 'Summer Walker', 'Daniel Caesar', 'H.E.R.', 'Alicia Keys'],
    rock_alt: ['Nirvana', 'Foo Fighters', 'Linkin Park', 'Green Day', 'Paramore', 'The Strokes', 'Metallica', 'Red Hot Chili Peppers'],
  },
  GB: {
    all: ['Central Cee', 'Stormzy', 'Dave', 'Skepta', 'Dua Lipa', 'Adele', 'Arctic Monkeys', 'Ed Sheeran'],
    hiphop_rap: ['Central Cee', 'Stormzy', 'Dave', 'Skepta', 'Little Simz', 'J Hus', 'Headie One', 'Aitch'],
    rock_alt: ['Arctic Monkeys', 'Radiohead', 'Oasis', 'Coldplay', 'Muse', 'Gorillaz', 'The 1975', 'Blur'],
    pop: ['Dua Lipa', 'Adele', 'Ed Sheeran', 'Harry Styles', 'Charli xcx', 'Sam Smith', 'Raye'],
    electronic: ['Fred again..', 'Disclosure', 'Calvin Harris', 'Bicep', 'Four Tet', 'Jamie xx'],
  },
  NG: {
    all: ['Burna Boy', 'Wizkid', 'Davido', 'Rema', 'Asake', 'Ayra Starr', 'Tems', 'Omah Lay'],
    afrobeats: ['Burna Boy', 'Wizkid', 'Davido', 'Rema', 'Asake', 'Ayra Starr', 'Tems', 'Omah Lay', 'Ckay', 'Olamide'],
    hiphop_rap: ['Olamide', 'Blaqbonez', 'Odumodublvck', 'Phyno', 'Falz', 'Ladipoe', 'M.I Abaga'],
  },
  JP: {
    all: ['YOASOBI', 'Ado', 'Kenshi Yonezu', 'Fujii Kaze', 'Official HIGE DANdism', 'Creepy Nuts', 'Vaundy', 'Hikaru Utada'],
    anime_ost: ['Hiroyuki Sawano', 'Yuki Kajiura', 'Joe Hisaishi', 'Kenshi Yonezu', 'LiSA', 'Aimer', 'YOASOBI', 'Creepy Nuts'],
    pop: ['YOASOBI', 'Ado', 'Kenshi Yonezu', 'Fujii Kaze', 'Official HIGE DANdism', 'Mrs. GREEN APPLE', 'Vaundy', 'Hikaru Utada'],
    rock_alt: ['ONE OK ROCK', 'RADWIMPS', 'King Gnu', 'ASIAN KUNG-FU GENERATION', 'Bump of Chicken', 'UVERworld'],
  },
  KR: {
    all: ['BTS', 'NewJeans', 'BLACKPINK', 'aespa', 'Stray Kids', 'SEVENTEEN', 'IVE', 'IU'],
    pop: ['BTS', 'NewJeans', 'BLACKPINK', 'aespa', 'Stray Kids', 'SEVENTEEN', 'IVE', 'IU', 'Jungkook', 'LE SSERAFIM'],
    hiphop_rap: ['ZICO', 'Jay Park', 'pH-1', 'Beenzino', 'Epik High', 'DPR LIVE', 'Changmo', 'Agust D'],
  },
  BR: {
    all: ['Anitta', 'Matue', 'Ludmilla', 'Alok', 'Luisa Sonza', 'MC Kevin o Chris', 'Seu Jorge', 'Emicida'],
    latin: ['Anitta', 'MC Kevin o Chris', 'Ludmilla', 'Luisa Sonza', 'Pedro Sampaio', 'Gloria Groove', 'Ivete Sangalo'],
    hiphop_rap: ['Matue', 'Racionais MC\'s', 'Emicida', 'Filipe Ret', 'Djonga', 'L7NNON', 'Baco Exu do Blues'],
  },
  ES: {
    all: ['Rosalia', 'Quevedo', 'C. Tangana', 'Aitana', 'Bad Gyal', 'Rels B', 'Morad', 'Alejandro Sanz'],
    latin: ['Rosalia', 'Quevedo', 'C. Tangana', 'Aitana', 'Bad Gyal', 'Rels B', 'Omar Montes', 'Lola Indigo'],
    hiphop_rap: ['Morad', 'Quevedo', 'Rels B', 'Natos y Waor', 'Kaze', 'C. Tangana', 'Delaossa'],
  },
  DE: {
    all: ['Apache 207', 'Luciano', 'RAF Camora', 'Cro', 'Paul Kalkbrenner', 'Ayliva', 'Ski Aggu', 'Rammstein'],
    hiphop_rap: ['Apache 207', 'Luciano', 'Bonez MC', 'RAF Camora', 'Cro', 'Kontra K', 'Pashanim', 'Sido'],
    electronic: ['Paul Kalkbrenner', 'Boris Brejcha', 'Robin Schulz', 'Zedd', 'Ben Bohmer', 'Purple Disco Machine'],
    pop: ['Ayliva', 'Cro', 'Apache 207', 'Nina Chuba', 'Mark Forster', 'Sarah Connor'],
  },
};

const LEAD_ARTIST_PAREN_FEAT_RE =
  /\s*[([](?:\s*(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by)\b[^)\]]*)[)\]]/gi;
const LEAD_ARTIST_SPLIT_RE =
  /(?:\b(?:featuring|feat|ft|with|prod\.?\s*by)\b\.?|[&,;/×]|\s+x\s+)/i;

export function extractLeadArtistName(rawArtistName: string): string {
  const cleaned = String(rawArtistName || '')
    .replace(LEAD_ARTIST_PAREN_FEAT_RE, ' ')
    .trim();
  if (!cleaned) return '';

  const segments = cleaned
    .split(LEAD_ARTIST_SPLIT_RE)
    .map((segment) => segment.replace(/[([{]+$/, '').trim())
    .filter(Boolean);

  return segments[0] ?? cleaned;
}

export function isJunkChannelOrCompilation(artistName: string, title: string): boolean {
  return JUNK_CHANNEL_OR_COMPILATION_RE.test(artistName) || JUNK_CHANNEL_OR_COMPILATION_RE.test(title);
}

export function getGenreSpecificSeedArtists(countryCode: string, genreId: string): string[] {
  const cc = countryCode.trim().toUpperCase();
  const genre = genreId.trim().toLowerCase();
  if (!cc || !genre || genre === 'all') return [];
  const specific = COUNTRY_GENRE_ARTIST_SEEDS[cc]?.[genre];
  return specific && specific.length > 0 ? [...specific] : [];
}

export function getSeedArtistsForCountryGenre(countryCode: string, genreId: string): string[] {
  const cc = countryCode.trim().toUpperCase();
  const genre = genreId.trim().toLowerCase() || 'all';
  const entry = COUNTRY_GENRE_ARTIST_SEEDS[cc];
  if (!entry) return [];

  if (genre !== 'all') {
    const specific = entry[genre];
    return specific && specific.length > 0 ? [...specific] : [];
  }

  const allSeeds = entry.all;
  if (allSeeds && allSeeds.length > 0) {
    return [...allSeeds];
  }
  const merged = new Set<string>();
  for (const list of Object.values(entry)) {
    if (!list) continue;
    for (const artist of list) merged.add(artist);
  }
  return [...merged];
}

export function getAllSeededArtistsForCountry(countryCode: string): string[] {
  const cc = countryCode.trim().toUpperCase();
  const entry = COUNTRY_GENRE_ARTIST_SEEDS[cc];
  if (!entry) return [];
  const merged = new Set<string>();
  for (const list of Object.values(entry)) {
    if (!list) continue;
    for (const artist of list) merged.add(artist);
  }
  return [...merged];
}

function matchesLeadArtistSeedPool(
  artistName: string,
  seedPool: readonly string[],
): boolean {
  const leadName = extractLeadArtistName(artistName);
  const leadNorm = normalizeArtistName(leadName);
  if (!leadNorm) return false;
  const fullNorm = normalizeArtistName(artistName);

  for (const seed of seedPool) {
    const seedNorm = normalizeArtistName(seed);
    if (!seedNorm) continue;
    if (leadNorm === seedNorm) return true;
    if (fullNorm && fullNorm === seedNorm) return true;
    if (seedNorm.length >= 4 && leadNorm.includes(seedNorm)) {
      return true;
    }
  }
  return false;
}

export function isLeadArtistSeededForGenre(
  artistName: string,
  countryCode: string,
  genreId: string,
): boolean {
  const genreSeeds = getGenreSpecificSeedArtists(countryCode, genreId);
  if (genreSeeds.length === 0) {
    return false;
  }
  return matchesLeadArtistSeedPool(artistName, genreSeeds);
}

export function isArtistVerifiedForCountry(
  artistName: string,
  countryCode: string,
  genreId = 'all',
): boolean {
  const allCountrySeeds = getAllSeededArtistsForCountry(countryCode);
  if (allCountrySeeds.length === 0) {
    return false;
  }

  const normalizedGenre = genreId.trim().toLowerCase() || 'all';
  if (normalizedGenre !== 'all') {
    const genreSeeds = getGenreSpecificSeedArtists(countryCode, normalizedGenre);
    if (genreSeeds.length > 0) {
      return matchesLeadArtistSeedPool(artistName, genreSeeds);
    }
  }

  return matchesLeadArtistSeedPool(artistName, allCountrySeeds);
}
