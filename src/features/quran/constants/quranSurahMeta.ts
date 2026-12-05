/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Static 114-Surah, 30-Juz, and 60-Hizb Madani Mushaf metadata for instant 0ms navigation
 * and offline-first progress calculation.
 */

import type { HizbMeta, JuzMeta, SurahMeta } from '../types/quran.types';

export const TOTAL_MUSHAF_PAGES = 604;
export const TOTAL_QURAN_AYAHS = 6236;

export const QURAN_SURAH_META: readonly SurahMeta[] = [
  { number: 1, arabicName: 'الفاتحة', englishName: 'Al-Fatihah', revelationType: 'Meccan', ayahCount: 7, startPage: 1, juzNumber: 1 },
  { number: 2, arabicName: 'البقرة', englishName: 'Al-Baqarah', revelationType: 'Medinan', ayahCount: 286, startPage: 2, juzNumber: 1 },
  { number: 3, arabicName: 'آل عمران', englishName: 'Ali \'Imran', revelationType: 'Medinan', ayahCount: 200, startPage: 50, juzNumber: 3 },
  { number: 4, arabicName: 'النساء', englishName: 'An-Nisa', revelationType: 'Medinan', ayahCount: 176, startPage: 77, juzNumber: 4 },
  { number: 5, arabicName: 'المائدة', englishName: 'Al-Ma\'idah', revelationType: 'Medinan', ayahCount: 120, startPage: 106, juzNumber: 6 },
  { number: 6, arabicName: 'الأنعام', englishName: 'Al-An\'am', revelationType: 'Meccan', ayahCount: 165, startPage: 128, juzNumber: 7 },
  { number: 7, arabicName: 'الأعراف', englishName: 'Al-A\'raf', revelationType: 'Meccan', ayahCount: 206, startPage: 151, juzNumber: 8 },
  { number: 8, arabicName: 'الأنفال', englishName: 'Al-Anfal', revelationType: 'Medinan', ayahCount: 75, startPage: 177, juzNumber: 9 },
  { number: 9, arabicName: 'التوبة', englishName: 'At-Tawbah', revelationType: 'Medinan', ayahCount: 129, startPage: 187, juzNumber: 10 },
  { number: 10, arabicName: 'يونس', englishName: 'Yunus', revelationType: 'Meccan', ayahCount: 109, startPage: 208, juzNumber: 11 },
  { number: 11, arabicName: 'هود', englishName: 'Hud', revelationType: 'Meccan', ayahCount: 123, startPage: 221, juzNumber: 11 },
  { number: 12, arabicName: 'يوسف', englishName: 'Yusuf', revelationType: 'Meccan', ayahCount: 111, startPage: 235, juzNumber: 12 },
  { number: 13, arabicName: 'الرعد', englishName: 'Ar-Ra\'d', revelationType: 'Medinan', ayahCount: 43, startPage: 249, juzNumber: 13 },
  { number: 14, arabicName: 'إبراهيم', englishName: 'Ibrahim', revelationType: 'Meccan', ayahCount: 52, startPage: 255, juzNumber: 13 },
  { number: 15, arabicName: 'الحجر', englishName: 'Al-Hijr', revelationType: 'Meccan', ayahCount: 99, startPage: 262, juzNumber: 14 },
  { number: 16, arabicName: 'النحل', englishName: 'An-Nahl', revelationType: 'Meccan', ayahCount: 128, startPage: 267, juzNumber: 14 },
  { number: 17, arabicName: 'الإسراء', englishName: 'Al-Isra', revelationType: 'Meccan', ayahCount: 111, startPage: 282, juzNumber: 15 },
  { number: 18, arabicName: 'الكهف', englishName: 'Al-Kahf', revelationType: 'Meccan', ayahCount: 110, startPage: 293, juzNumber: 15 },
  { number: 19, arabicName: 'مريم', englishName: 'Maryam', revelationType: 'Meccan', ayahCount: 98, startPage: 305, juzNumber: 16 },
  { number: 20, arabicName: 'طه', englishName: 'Taha', revelationType: 'Meccan', ayahCount: 135, startPage: 312, juzNumber: 16 },
  { number: 21, arabicName: 'الأنبياء', englishName: 'Al-Anbya', revelationType: 'Meccan', ayahCount: 112, startPage: 322, juzNumber: 17 },
  { number: 22, arabicName: 'الحج', englishName: 'Al-Hajj', revelationType: 'Medinan', ayahCount: 78, startPage: 332, juzNumber: 17 },
  { number: 23, arabicName: 'المؤمنون', englishName: 'Al-Mu\'minun', revelationType: 'Meccan', ayahCount: 118, startPage: 342, juzNumber: 18 },
  { number: 24, arabicName: 'النور', englishName: 'An-Nur', revelationType: 'Medinan', ayahCount: 64, startPage: 350, juzNumber: 18 },
  { number: 25, arabicName: 'الفرقان', englishName: 'Al-Furqan', revelationType: 'Meccan', ayahCount: 77, startPage: 359, juzNumber: 18 },
  { number: 26, arabicName: 'الشعراء', englishName: 'Ash-Shu\'ara', revelationType: 'Meccan', ayahCount: 227, startPage: 367, juzNumber: 19 },
  { number: 27, arabicName: 'النمل', englishName: 'An-Naml', revelationType: 'Meccan', ayahCount: 93, startPage: 377, juzNumber: 19 },
  { number: 28, arabicName: 'القصص', englishName: 'Al-Qasas', revelationType: 'Meccan', ayahCount: 88, startPage: 385, juzNumber: 20 },
  { number: 29, arabicName: 'العنكبوت', englishName: 'Al-\'Ankabut', revelationType: 'Meccan', ayahCount: 69, startPage: 396, juzNumber: 20 },
  { number: 30, arabicName: 'الروم', englishName: 'Ar-Rum', revelationType: 'Meccan', ayahCount: 60, startPage: 404, juzNumber: 21 },
  { number: 31, arabicName: 'لقمان', englishName: 'Luqman', revelationType: 'Meccan', ayahCount: 34, startPage: 411, juzNumber: 21 },
  { number: 32, arabicName: 'السجدة', englishName: 'As-Sajdah', revelationType: 'Meccan', ayahCount: 30, startPage: 415, juzNumber: 21 },
  { number: 33, arabicName: 'الأحزاب', englishName: 'Al-Ahzab', revelationType: 'Medinan', ayahCount: 73, startPage: 418, juzNumber: 21 },
  { number: 34, arabicName: 'سبأ', englishName: 'Saba', revelationType: 'Meccan', ayahCount: 54, startPage: 428, juzNumber: 22 },
  { number: 35, arabicName: 'فاطر', englishName: 'Fatir', revelationType: 'Meccan', ayahCount: 45, startPage: 434, juzNumber: 22 },
  { number: 36, arabicName: 'يس', englishName: 'Ya-Sin', revelationType: 'Meccan', ayahCount: 83, startPage: 440, juzNumber: 22 },
  { number: 37, arabicName: 'الصافات', englishName: 'As-Saffat', revelationType: 'Meccan', ayahCount: 182, startPage: 446, juzNumber: 23 },
  { number: 38, arabicName: 'ص', englishName: 'Sad', revelationType: 'Meccan', ayahCount: 88, startPage: 453, juzNumber: 23 },
  { number: 39, arabicName: 'الزمر', englishName: 'Az-Zumar', revelationType: 'Meccan', ayahCount: 75, startPage: 458, juzNumber: 23 },
  { number: 40, arabicName: 'غافر', englishName: 'Ghafir', revelationType: 'Meccan', ayahCount: 85, startPage: 467, juzNumber: 24 },
  { number: 41, arabicName: 'فصلت', englishName: 'Fussilat', revelationType: 'Meccan', ayahCount: 54, startPage: 477, juzNumber: 24 },
  { number: 42, arabicName: 'الشورى', englishName: 'Ash-Shuraa', revelationType: 'Meccan', ayahCount: 53, startPage: 483, juzNumber: 25 },
  { number: 43, arabicName: 'الزخرف', englishName: 'Az-Zukhruf', revelationType: 'Meccan', ayahCount: 89, startPage: 489, juzNumber: 25 },
  { number: 44, arabicName: 'الدخان', englishName: 'Ad-Dukhan', revelationType: 'Meccan', ayahCount: 59, startPage: 496, juzNumber: 25 },
  { number: 45, arabicName: 'الجاثية', englishName: 'Al-Jathiyah', revelationType: 'Meccan', ayahCount: 37, startPage: 499, juzNumber: 25 },
  { number: 46, arabicName: 'الأحقاف', englishName: 'Al-Ahqaf', revelationType: 'Meccan', ayahCount: 35, startPage: 502, juzNumber: 26 },
  { number: 47, arabicName: 'محمد', englishName: 'Muhammad', revelationType: 'Medinan', ayahCount: 38, startPage: 507, juzNumber: 26 },
  { number: 48, arabicName: 'الفتح', englishName: 'Al-Fath', revelationType: 'Medinan', ayahCount: 29, startPage: 511, juzNumber: 26 },
  { number: 49, arabicName: 'الحجرات', englishName: 'Al-Hujurat', revelationType: 'Medinan', ayahCount: 18, startPage: 515, juzNumber: 26 },
  { number: 50, arabicName: 'ق', englishName: 'Qaf', revelationType: 'Meccan', ayahCount: 45, startPage: 518, juzNumber: 26 },
  { number: 51, arabicName: 'الذاريات', englishName: 'Adh-Dhariyat', revelationType: 'Meccan', ayahCount: 60, startPage: 520, juzNumber: 26 },
  { number: 52, arabicName: 'الطور', englishName: 'At-Tur', revelationType: 'Meccan', ayahCount: 49, startPage: 523, juzNumber: 27 },
  { number: 53, arabicName: 'النجم', englishName: 'An-Najm', revelationType: 'Meccan', ayahCount: 62, startPage: 526, juzNumber: 27 },
  { number: 54, arabicName: 'القمر', englishName: 'Al-Qamar', revelationType: 'Meccan', ayahCount: 55, startPage: 528, juzNumber: 27 },
  { number: 55, arabicName: 'الرحمن', englishName: 'Ar-Rahman', revelationType: 'Medinan', ayahCount: 78, startPage: 531, juzNumber: 27 },
  { number: 56, arabicName: 'الواقعة', englishName: 'Al-Waqi\'ah', revelationType: 'Meccan', ayahCount: 96, startPage: 534, juzNumber: 27 },
  { number: 57, arabicName: 'الحديد', englishName: 'Al-Hadid', revelationType: 'Medinan', ayahCount: 29, startPage: 537, juzNumber: 27 },
  { number: 58, arabicName: 'المجادلة', englishName: 'Al-Mujadila', revelationType: 'Medinan', ayahCount: 22, startPage: 542, juzNumber: 28 },
  { number: 59, arabicName: 'الحشر', englishName: 'Al-Hashr', revelationType: 'Medinan', ayahCount: 24, startPage: 545, juzNumber: 28 },
  { number: 60, arabicName: 'الممتحنة', englishName: 'Al-Mumtahanah', revelationType: 'Medinan', ayahCount: 13, startPage: 549, juzNumber: 28 },
  { number: 61, arabicName: 'الصف', englishName: 'As-Saf', revelationType: 'Medinan', ayahCount: 14, startPage: 551, juzNumber: 28 },
  { number: 62, arabicName: 'الجمعة', englishName: 'Al-Jumu\'ah', revelationType: 'Medinan', ayahCount: 11, startPage: 553, juzNumber: 28 },
  { number: 63, arabicName: 'المنافقون', englishName: 'Al-Munafiqun', revelationType: 'Medinan', ayahCount: 11, startPage: 554, juzNumber: 28 },
  { number: 64, arabicName: 'التغابن', englishName: 'At-Taghabun', revelationType: 'Medinan', ayahCount: 18, startPage: 556, juzNumber: 28 },
  { number: 65, arabicName: 'الطلاق', englishName: 'At-Talaq', revelationType: 'Medinan', ayahCount: 12, startPage: 558, juzNumber: 28 },
  { number: 66, arabicName: 'التحريم', englishName: 'At-Tahrim', revelationType: 'Medinan', ayahCount: 12, startPage: 560, juzNumber: 28 },
  { number: 67, arabicName: 'الملك', englishName: 'Al-Mulk', revelationType: 'Meccan', ayahCount: 30, startPage: 562, juzNumber: 29 },
  { number: 68, arabicName: 'القلم', englishName: 'Al-Qalam', revelationType: 'Meccan', ayahCount: 52, startPage: 564, juzNumber: 29 },
  { number: 69, arabicName: 'الحاقة', englishName: 'Al-Haqqah', revelationType: 'Meccan', ayahCount: 52, startPage: 566, juzNumber: 29 },
  { number: 70, arabicName: 'المعارج', englishName: 'Al-Ma\'arij', revelationType: 'Meccan', ayahCount: 44, startPage: 568, juzNumber: 29 },
  { number: 71, arabicName: 'نوح', englishName: 'Nuh', revelationType: 'Meccan', ayahCount: 28, startPage: 570, juzNumber: 29 },
  { number: 72, arabicName: 'الجن', englishName: 'Al-Jinn', revelationType: 'Meccan', ayahCount: 28, startPage: 572, juzNumber: 29 },
  { number: 73, arabicName: 'المزمل', englishName: 'Al-Muzzammil', revelationType: 'Meccan', ayahCount: 20, startPage: 574, juzNumber: 29 },
  { number: 74, arabicName: 'المدثر', englishName: 'Al-Muddaththir', revelationType: 'Meccan', ayahCount: 56, startPage: 575, juzNumber: 29 },
  { number: 75, arabicName: 'القيامة', englishName: 'Al-Qiyamah', revelationType: 'Meccan', ayahCount: 40, startPage: 577, juzNumber: 29 },
  { number: 76, arabicName: 'الإنسان', englishName: 'Al-Insan', revelationType: 'Medinan', ayahCount: 31, startPage: 578, juzNumber: 29 },
  { number: 77, arabicName: 'المرسلات', englishName: 'Al-Mursalat', revelationType: 'Meccan', ayahCount: 50, startPage: 580, juzNumber: 29 },
  { number: 78, arabicName: 'النبأ', englishName: 'An-Naba', revelationType: 'Meccan', ayahCount: 40, startPage: 582, juzNumber: 30 },
  { number: 79, arabicName: 'النازعات', englishName: 'An-Nazi\'at', revelationType: 'Meccan', ayahCount: 46, startPage: 583, juzNumber: 30 },
  { number: 80, arabicName: 'عبس', englishName: '\'Abasa', revelationType: 'Meccan', ayahCount: 42, startPage: 585, juzNumber: 30 },
  { number: 81, arabicName: 'التكوير', englishName: 'At-Takwir', revelationType: 'Meccan', ayahCount: 29, startPage: 586, juzNumber: 30 },
  { number: 82, arabicName: 'الانفطار', englishName: 'Al-Infitar', revelationType: 'Meccan', ayahCount: 19, startPage: 587, juzNumber: 30 },
  { number: 83, arabicName: 'المطففين', englishName: 'Al-Mutaffifin', revelationType: 'Meccan', ayahCount: 36, startPage: 587, juzNumber: 30 },
  { number: 84, arabicName: 'الانشقاق', englishName: 'Al-Inshiqaq', revelationType: 'Meccan', ayahCount: 25, startPage: 589, juzNumber: 30 },
  { number: 85, arabicName: 'البروج', englishName: 'Al-Buruj', revelationType: 'Meccan', ayahCount: 22, startPage: 590, juzNumber: 30 },
  { number: 86, arabicName: 'الطارق', englishName: 'At-Tariq', revelationType: 'Meccan', ayahCount: 17, startPage: 591, juzNumber: 30 },
  { number: 87, arabicName: 'الأعلى', englishName: 'Al-A\'la', revelationType: 'Meccan', ayahCount: 19, startPage: 591, juzNumber: 30 },
  { number: 88, arabicName: 'الغاشية', englishName: 'Al-Ghashiyah', revelationType: 'Meccan', ayahCount: 26, startPage: 592, juzNumber: 30 },
  { number: 89, arabicName: 'الفجر', englishName: 'Al-Fajr', revelationType: 'Meccan', ayahCount: 30, startPage: 593, juzNumber: 30 },
  { number: 90, arabicName: 'البلد', englishName: 'Al-Balad', revelationType: 'Meccan', ayahCount: 20, startPage: 594, juzNumber: 30 },
  { number: 91, arabicName: 'الشمس', englishName: 'Ash-Shams', revelationType: 'Meccan', ayahCount: 15, startPage: 595, juzNumber: 30 },
  { number: 92, arabicName: 'الليل', englishName: 'Al-Layl', revelationType: 'Meccan', ayahCount: 21, startPage: 595, juzNumber: 30 },
  { number: 93, arabicName: 'الضحى', englishName: 'Ad-Duhaa', revelationType: 'Meccan', ayahCount: 11, startPage: 596, juzNumber: 30 },
  { number: 94, arabicName: 'الشرح', englishName: 'Ash-Sharh', revelationType: 'Meccan', ayahCount: 8, startPage: 596, juzNumber: 30 },
  { number: 95, arabicName: 'التين', englishName: 'At-Tin', revelationType: 'Meccan', ayahCount: 8, startPage: 597, juzNumber: 30 },
  { number: 96, arabicName: 'العلق', englishName: 'Al-\'Alaq', revelationType: 'Meccan', ayahCount: 19, startPage: 597, juzNumber: 30 },
  { number: 97, arabicName: 'القدر', englishName: 'Al-Qadr', revelationType: 'Meccan', ayahCount: 5, startPage: 598, juzNumber: 30 },
  { number: 98, arabicName: 'البينة', englishName: 'Al-Bayyinah', revelationType: 'Medinan', ayahCount: 8, startPage: 598, juzNumber: 30 },
  { number: 99, arabicName: 'الزلزلة', englishName: 'Az-Zalzalah', revelationType: 'Medinan', ayahCount: 8, startPage: 599, juzNumber: 30 },
  { number: 100, arabicName: 'العاديات', englishName: 'Al-\'Adiyat', revelationType: 'Meccan', ayahCount: 11, startPage: 599, juzNumber: 30 },
  { number: 101, arabicName: 'القارعة', englishName: 'Al-Qari\'ah', revelationType: 'Meccan', ayahCount: 11, startPage: 600, juzNumber: 30 },
  { number: 102, arabicName: 'التكاثر', englishName: 'At-Takathur', revelationType: 'Meccan', ayahCount: 8, startPage: 600, juzNumber: 30 },
  { number: 103, arabicName: 'العصر', englishName: 'Al-\'Asr', revelationType: 'Meccan', ayahCount: 3, startPage: 601, juzNumber: 30 },
  { number: 104, arabicName: 'الهمزة', englishName: 'Al-Humazah', revelationType: 'Meccan', ayahCount: 9, startPage: 601, juzNumber: 30 },
  { number: 105, arabicName: 'الفيل', englishName: 'Al-Fil', revelationType: 'Meccan', ayahCount: 5, startPage: 601, juzNumber: 30 },
  { number: 106, arabicName: 'قريش', englishName: 'Quraysh', revelationType: 'Meccan', ayahCount: 4, startPage: 602, juzNumber: 30 },
  { number: 107, arabicName: 'الماعون', englishName: 'Al-Ma\'un', revelationType: 'Meccan', ayahCount: 7, startPage: 602, juzNumber: 30 },
  { number: 108, arabicName: 'الكوثر', englishName: 'Al-Kawthar', revelationType: 'Meccan', ayahCount: 3, startPage: 602, juzNumber: 30 },
  { number: 109, arabicName: 'الكافرون', englishName: 'Al-Kafirun', revelationType: 'Meccan', ayahCount: 6, startPage: 603, juzNumber: 30 },
  { number: 110, arabicName: 'النصر', englishName: 'An-Nasr', revelationType: 'Medinan', ayahCount: 3, startPage: 603, juzNumber: 30 },
  { number: 111, arabicName: 'المسد', englishName: 'Al-Masad', revelationType: 'Meccan', ayahCount: 5, startPage: 603, juzNumber: 30 },
  { number: 112, arabicName: 'الإخلاص', englishName: 'Al-Ikhlas', revelationType: 'Meccan', ayahCount: 4, startPage: 604, juzNumber: 30 },
  { number: 113, arabicName: 'الفلق', englishName: 'Al-Falaq', revelationType: 'Meccan', ayahCount: 5, startPage: 604, juzNumber: 30 },
  { number: 114, arabicName: 'الناس', englishName: 'An-Nas', revelationType: 'Meccan', ayahCount: 6, startPage: 604, juzNumber: 30 },
] as const;

const JUZ_START_PAGES: readonly number[] = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

const ARABIC_ORDINALS_30: readonly string[] = [
  'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس',
  'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر',
  'السادس عشر', 'السابع عشر', 'الثامن عشر', 'التاسع عشر', 'العشرون',
  'الحادي والعشرون', 'الثاني والعشرون', 'الثالث والعشرون', 'الرابع والعشرون', 'الخامس والعشرون',
  'السادس والعشرون', 'السابع والعشرون', 'الثامن والعشرون', 'التاسع والعشرون', 'الثلاثون',
];

export const QURAN_JUZ_META: readonly JuzMeta[] = JUZ_START_PAGES.map((startPage, idx) => {
  const number = idx + 1;
  const nextStart = JUZ_START_PAGES[idx + 1];
  const endPage = nextStart ? nextStart - 1 : TOTAL_MUSHAF_PAGES;
  return {
    number,
    arabicLabel: `الجزء ${ARABIC_ORDINALS_30[idx] ?? String(number)}`,
    startPage,
    endPage,
  };
});

const HIZB_START_PAGES: readonly number[] = [
  1, 11, 22, 32, 42, 51, 62, 72, 82, 92,
  102, 112, 121, 132, 142, 151, 162, 172, 182, 192,
  201, 212, 222, 231, 242, 252, 262, 272, 282, 292,
  302, 312, 322, 332, 342, 352, 362, 371, 382, 392,
  402, 411, 422, 431, 442, 451, 462, 472, 482, 491,
  502, 511, 522, 531, 542, 551, 562, 572, 582, 591,
];

export const QURAN_HIZB_META: readonly HizbMeta[] = HIZB_START_PAGES.map((startPage, idx) => {
  const number = idx + 1;
  const nextStart = HIZB_START_PAGES[idx + 1];
  const endPage = nextStart ? nextStart - 1 : TOTAL_MUSHAF_PAGES;
  return {
    number,
    juzNumber: Math.floor(idx / 2) + 1,
    arabicLabel: `الحزب ${number}`,
    startPage,
    endPage,
  };
});

export function getSurahByNumber(surahNumber: number): SurahMeta {
  return QURAN_SURAH_META[Math.max(0, Math.min(113, surahNumber - 1))];
}

export function getSurahForPage(pageNumber: number): SurahMeta {
  const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, pageNumber));
  let matched = QURAN_SURAH_META[0];
  for (const s of QURAN_SURAH_META) {
    if (s.startPage <= clamped) {
      matched = s;
    } else {
      break;
    }
  }
  return matched;
}

export function getJuzForPage(pageNumber: number): JuzMeta {
  const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, pageNumber));
  for (let i = QURAN_JUZ_META.length - 1; i >= 0; i--) {
    if (QURAN_JUZ_META[i].startPage <= clamped) {
      return QURAN_JUZ_META[i];
    }
  }
  return QURAN_JUZ_META[0];
}

export function getHizbForPage(pageNumber: number): HizbMeta {
  const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, pageNumber));
  for (let i = QURAN_HIZB_META.length - 1; i >= 0; i--) {
    if (QURAN_HIZB_META[i].startPage <= clamped) {
      return QURAN_HIZB_META[i];
    }
  }
  return QURAN_HIZB_META[0];
}

export function clampMushafPage(pageNumber: number): number {
  if (!Number.isFinite(pageNumber)) return 1;
  return Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Math.round(pageNumber)));
}

/**
 * Computes the Madani Mushaf two-page facing spread `[rightPage, leftPage]`.
 * In RTL physical Mushaf layout, odd pages are on the right (recto) and
 * even pages face them on the left (verso): [1, 2], [3, 4], ..., [603, 604].
 */
export function getSpreadForPage(pageNumber: number): { rightPage: number; leftPage: number } {
  const clamped = clampMushafPage(pageNumber);
  const rightPage = clamped % 2 === 1 ? clamped : clamped - 1;
  const leftPage = Math.min(TOTAL_MUSHAF_PAGES, rightPage + 1);
  return { rightPage, leftPage };
}

export function toArabicIndicDigits(value: number | string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(value).replace(/\d/g, (d) => map[Number(d)] ?? d);
}

export function normalizeArabicForSearch(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
