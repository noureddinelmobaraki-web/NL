/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Free zero-key Quran API client with multi-CDN fallbacks, Tajweed bracket parser,
 * 90+ language support, 5 Classical Tafsirs, full reciter roster, and offline caching.
 */

import { getTafsirBookSpec } from '../constants/quranBooksCatalog';
import {
  clampMushafPage,
  getSurahByNumber,
  normalizeArabicForSearch,
  QURAN_SURAH_META,
  TOTAL_MUSHAF_PAGES,
} from '../constants/quranSurahMeta';
import type {
  MushafPageData,
  MushafPageSurahHeader,
  QuranAyahItem,
  QuranLanguageEdition,
  QuranSearchHit,
  ReciterOption,
  SurahTafsirVerseItem,
  TafsirAyahResult,
  TafsirBookId,
  TajweedSegment,
} from '../types/quran.types';

const CACHE_PREFIX = 'nl:quran:cache:v1:';
const memoryCache = new Map<string, unknown>();

function readLocalCache<T>(key: string): T | null {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, value: T): void {
  memoryCache.set(key, value);
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota overflow; memoryCache remains active
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 9500, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// ---------------------------------------------------------------------------
// Tajweed Bracket Parser (`quran-tajweed`)
// Example tags: [h:1[ٱ]], [g[نّ]], [q[د]], [m[ـٰٓ]], [f[ن ]], [n[ـٰ]], [l[ل]], [s[ا]]
// ---------------------------------------------------------------------------
function mapTajweedCode(code: string): TajweedSegment['rule'] {
  const ch = code.charAt(0).toLowerCase();
  switch (ch) {
    case 'h':
      return 'hamza';
    case 's':
      return 'silent';
    case 'l':
      return 'lam_shamsiyyah';
    case 'n':
      return 'madd_2';
    case 'p':
    case 'o':
      return 'madd_4_5';
    case 'm':
      return 'madd_6';
    case 'q':
      return 'qalqalah';
    case 'f':
    case 'c':
      return 'ikhfa';
    case 'u':
    case 'a':
      return 'idgham';
    case 'i':
      return 'iqlab';
    case 'g':
      return 'ghunnah';
    default:
      return 'normal';
  }
}

export function parseTajweedText(rawText: string): {
  plainText: string;
  segments: TajweedSegment[];
} {
  if (!rawText || !rawText.includes('[')) {
    return {
      plainText: rawText,
      segments: [{ text: rawText, rule: 'normal' }],
    };
  }

  const segments: TajweedSegment[] = [];
  const plainParts: string[] = [];
  // Matches AlQuran.cloud Tajweed tokens such as `[h:123[text]` or `[g[text]]`
  const tokenRe = /\[([a-zA-Z]+)(?::\d+)?\[([^\]]*)\]\]?/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(rawText)) !== null) {
    if (match.index > cursor) {
      const normalSlice = rawText.slice(cursor, match.index);
      if (normalSlice) {
        segments.push({ text: normalSlice, rule: 'normal' });
        plainParts.push(normalSlice);
      }
    }
    const rule = mapTajweedCode(match[1]);
    const innerText = match[2];
    if (innerText) {
      segments.push({ text: innerText, rule });
      plainParts.push(innerText);
    }
    cursor = tokenRe.lastIndex;
  }

  if (cursor < rawText.length) {
    const tail = rawText.slice(cursor);
    if (tail) {
      segments.push({ text: tail, rule: 'normal' });
      plainParts.push(tail);
    }
  }

  return {
    plainText: plainParts.join(''),
    segments,
  };
}

// ---------------------------------------------------------------------------
// Mushaf Page Fetcher (604 Madani pages + Optional 90+ language translation)
// ---------------------------------------------------------------------------
interface AlQuranPageApiAyah {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  page: number;
  hizbQuarter: number;
  sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
  surah: {
    number: number;
    name: string;
    englishName: string;
    revelationType: 'Meccan' | 'Medinan';
    numberOfAyahs: number;
  };
}

interface AlQuranPageApiResponse {
  code: number;
  data: {
    number: number;
    ayahs: AlQuranPageApiAyah[];
  };
}

interface FawazPageVerse {
  chapter: number;
  verse: number;
  text: string;
}

const BASMALA_CLEAN_PREFIX = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

function stripInlineBasmala(text: string, surahNumber: number, ayahNumber: number): string {
  // For Surahs other than Al-Fatihah (1) and At-Tawbah (9), API often prepends Basmala inside Ayah 1.
  if (surahNumber === 1 || surahNumber === 9 || ayahNumber !== 1) {
    return text;
  }
  const normalizedBasmala = 'بسم الله الرحمن الرحيم';
  const trimmed = text.trim();
  if (trimmed.startsWith(BASMALA_CLEAN_PREFIX)) {
    return trimmed.slice(BASMALA_CLEAN_PREFIX.length).trim();
  }
  // Robust diacritic-tolerant strip across the first ~4 words if they match Basmala
  const words = trimmed.split(/\s+/);
  if (words.length > 4) {
    const firstFour = normalizeArabicForSearch(words.slice(0, 4).join(' '));
    if (firstFour === normalizedBasmala) {
      return words.slice(4).join(' ').trim();
    }
  }
  return trimmed;
}

async function fetchTranslationPageMap(
  editionKey: string,
  pageNo: number,
  signal?: AbortSignal,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!editionKey || editionKey === 'arabic-uthmani') return map;

  const cacheKey = `tr:${editionKey}:${pageNo}`;
  const cached = readLocalCache<Record<string, string>>(cacheKey);
  if (cached) {
    Object.entries(cached).forEach(([k, v]) => map.set(k, v));
    return map;
  }

  const urls = [
    `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${editionKey}/pages/${pageNo}.min.json`,
    `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${editionKey}/pages/${pageNo}.json`,
    `https://raw.githubusercontent.com/fawazahmed0/quran-api/1/editions/${editionKey}/pages/${pageNo}.min.json`,
  ];

  for (const url of urls) {
    try {
      const payload = await fetchJsonWithTimeout<{ pages?: FawazPageVerse[]; verses?: FawazPageVerse[] }>(
        url,
        9000,
        signal,
      );
      const list = payload.pages ?? payload.verses ?? [];
      if (Array.isArray(list) && list.length > 0) {
        const record: Record<string, string> = {};
        for (const item of list) {
          const k = `${item.chapter}:${item.verse}`;
          map.set(k, item.text);
          record[k] = item.text;
        }
        writeLocalCache(cacheKey, record);
        return map;
      }
    } catch {
      // try next fallback URL
    }
  }

  return map;
}

export async function fetchMushafPage(
  rawPageNo: number,
  options: { tajweed?: boolean; translationEdition?: string; signal?: AbortSignal } = {},
): Promise<MushafPageData> {
  const pageNo = clampMushafPage(rawPageNo);
  const useTajweed = Boolean(options.tajweed);
  const edition = useTajweed ? 'quran-tajweed' : 'quran-uthmani-quran-academy';
  const pageCacheKey = `page:${edition}:${pageNo}`;

  let baseData = readLocalCache<MushafPageData>(pageCacheKey);

  if (!baseData) {
    const primaryUrl = `https://api.alquran.cloud/v1/page/${pageNo}/${edition}`;
    let apiRes: AlQuranPageApiResponse | null = null;
    try {
      apiRes = await fetchJsonWithTimeout<AlQuranPageApiResponse>(primaryUrl, 10000, options.signal);
    } catch (err) {
      if (useTajweed) {
        // Fallback smoothly to Uthmani if Tajweed endpoint is temporarily unreachable
        apiRes = await fetchJsonWithTimeout<AlQuranPageApiResponse>(
          `https://api.alquran.cloud/v1/page/${pageNo}/quran-uthmani-quran-academy`,
          10000,
          options.signal,
        );
      } else {
        throw err;
      }
    }

    const rawAyahs = apiRes?.data?.ayahs ?? [];
    if (rawAyahs.length === 0) {
      throw new Error(`No ayahs returned for Mushaf page ${pageNo}`);
    }

    const surahHeaders: MushafPageSurahHeader[] = [];
    const seenHeaderSurahs = new Set<number>();

    const ayahs: QuranAyahItem[] = rawAyahs.map((item) => {
      const surahMeta = getSurahByNumber(item.surah.number);
      const isSurahStart = item.numberInSurah === 1;
      if (isSurahStart && !seenHeaderSurahs.has(item.surah.number)) {
        seenHeaderSurahs.add(item.surah.number);
        surahHeaders.push({
          surahNumber: item.surah.number,
          arabicName: surahMeta.arabicName,
          englishName: surahMeta.englishName,
          revelationType: item.surah.revelationType,
          ayahCount: item.surah.numberOfAyahs,
          showBasmala: item.surah.number !== 1 && item.surah.number !== 9,
        });
      }

      if (useTajweed && item.text.includes('[')) {
        const cleanedRaw = stripInlineBasmala(item.text, item.surah.number, item.numberInSurah);
        const parsed = parseTajweedText(cleanedRaw);
        return {
          globalNumber: item.number,
          surahNumber: item.surah.number,
          surahArabicName: surahMeta.arabicName,
          surahEnglishName: surahMeta.englishName,
          surahRevelationType: item.surah.revelationType,
          ayahInSurah: item.numberInSurah,
          textUthmani: parsed.plainText,
          textTajweedRaw: cleanedRaw,
          tajweedSegments: parsed.segments,
          juz: item.juz,
          hizbQuarter: item.hizbQuarter,
          page: pageNo,
          sajdah: Boolean(item.sajda),
          isSurahStart,
        };
      }

      const cleanedText = stripInlineBasmala(item.text, item.surah.number, item.numberInSurah);
      return {
        globalNumber: item.number,
        surahNumber: item.surah.number,
        surahArabicName: surahMeta.arabicName,
        surahEnglishName: surahMeta.englishName,
        surahRevelationType: item.surah.revelationType,
        ayahInSurah: item.numberInSurah,
        textUthmani: cleanedText,
        juz: item.juz,
        hizbQuarter: item.hizbQuarter,
        page: pageNo,
        sajdah: Boolean(item.sajda),
        isSurahStart,
      };
    });

    baseData = {
      pageNumber: pageNo,
      juzNumber: ayahs[0].juz,
      hizbQuarter: ayahs[0].hizbQuarter,
      surahHeaders,
      ayahs,
    };

    writeLocalCache(pageCacheKey, baseData);
  }

  if (options.translationEdition && options.translationEdition !== 'arabic-uthmani') {
    const trMap = await fetchTranslationPageMap(options.translationEdition, pageNo, options.signal);
    return {
      ...baseData,
      translationEdition: options.translationEdition,
      ayahs: baseData.ayahs.map((a) => ({
        ...a,
        translationText: trMap.get(`${a.surahNumber}:${a.ayahInSurah}`),
      })),
    };
  }

  return baseData;
}

// ---------------------------------------------------------------------------
// Reciter Catalog (All verse-by-verse AlQuran.cloud + EveryAyah fallbacks)
// ---------------------------------------------------------------------------
const CURATED_EVERYAYAH_RECITERS: readonly ReciterOption[] = [
  { id: 'ar.alafasy', nameAr: 'مشاري راشد العفاسي', nameEn: 'Mishary Rashid Alafasy', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Alafasy_128kbps' },
  { id: 'ar.abdulbasitmurattal', nameAr: 'عبد الباسط عبد الصمد (مرتل)', nameEn: 'Abdul Basit (Murattal)', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'ar.abdulsamad', nameAr: 'عبد الباسط عبد الصمد (مجود)', nameEn: 'Abdul Basit (Mujawwad)', style: 'مجود', language: 'ar', bitrate: 64, everyAyahFolder: 'Abdul_Basit_Mujawwad_128kbps' },
  { id: 'ar.husary', nameAr: 'محمود خليل الحصري', nameEn: 'Mahmoud Khalil Al-Husary', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Husary_128kbps' },
  { id: 'ar.husarymujawwad', nameAr: 'محمود خليل الحصري (مجود)', nameEn: 'Al-Husary (Mujawwad)', style: 'مجود', language: 'ar', bitrate: 128, everyAyahFolder: 'Husary_Mujawwad_64kbps' },
  { id: 'ar.minshawi', nameAr: 'محمد صديق المنشاوي', nameEn: 'Mohamed Siddiq Al-Minshawi', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Minshawy_Murattal_128kbps' },
  { id: 'ar.minshawimujawwad', nameAr: 'محمد صديق المنشاوي (مجود)', nameEn: 'Al-Minshawi (Mujawwad)', style: 'مجود', language: 'ar', bitrate: 64, everyAyahFolder: 'Minshawy_Mujawwad_192kbps' },
  { id: 'ar.mahermuaiqly', nameAr: 'ماهر المعيقلي', nameEn: 'Maher Al Muaiqly', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'MaherAlMuaiqly128kbps' },
  { id: 'ar.abdurrahmaansudais', nameAr: 'عبد الرحمن السديس', nameEn: 'Abdurrahman As-Sudais', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Abdurrahmaan_As-Sudais_192kbps' },
  { id: 'ar.saoodshuraym', nameAr: 'سعود الشريم', nameEn: 'Saood bin Ibraaheem Ash-Shuraym', style: 'مرتل', language: 'ar', bitrate: 64, everyAyahFolder: 'Saood_ash-Shuraym_128kbps' },
  { id: 'ar.shaatree', nameAr: 'أبو بكر الشاطري', nameEn: 'Abu Bakr Ash-Shaatree', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Abu_Bakr_Ash-Shaatree_128kbps' },
  { id: 'ar.hudhaify', nameAr: 'علي الحذيفي', nameEn: 'Ali Al-Hudhaify', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Hudhaify_128kbps' },
  { id: 'ar.ahmedajamy', nameAr: 'أحمد بن علي العجمي', nameEn: 'Ahmed Al-Ajamy', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'ahmed_ibn_ali_al_ajamy_128kbps' },
  { id: 'ar.muhammadjibreel', nameAr: 'محمد جبريل', nameEn: 'Muhammad Jibreel', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Muhammad_Jibreel_128kbps' },
  { id: 'ar.aymanswoaid', nameAr: 'أيمن سويد', nameEn: 'Ayman Sowaid', style: 'مرتل', language: 'ar', bitrate: 64, everyAyahFolder: 'Ayman_Sowaid_64kbps' },
  { id: 'ar.parhizgar', nameAr: 'شهريار برهيزكار', nameEn: 'Shahriar Parhizgar', style: 'مرتل', language: 'ar', bitrate: 48, everyAyahFolder: 'Parhizgar_48kbps' },
  { id: 'ar.hanirifai', nameAr: 'هاني الرفاعي', nameEn: 'Hani Ar-Rifai', style: 'مرتل', language: 'ar', bitrate: 128, everyAyahFolder: 'Hani_Rifai_192kbps' },
];

export const DEFAULT_RECITER_ID = 'ar.alafasy';

export function getDefaultReciters(): ReciterOption[] {
  return [...CURATED_EVERYAYAH_RECITERS];
}

export async function fetchAllAvailableReciters(signal?: AbortSignal): Promise<ReciterOption[]> {
  const cacheKey = 'reciters:v1';
  const cached = readLocalCache<ReciterOption[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const byId = new Map<string, ReciterOption>();
  for (const r of CURATED_EVERYAYAH_RECITERS) {
    byId.set(r.id, r);
  }

  try {
    const res = await fetchJsonWithTimeout<{
      data: Array<{
        identifier: string;
        language: string;
        name: string;
        englishName: string;
        format: string;
        type: string;
      }>;
    }>('https://api.alquran.cloud/v1/edition?format=audio&type=versebyverse', 9000, signal);

    for (const item of res.data ?? []) {
      const existing = byId.get(item.identifier);
      if (existing) {
        byId.set(item.identifier, {
          ...existing,
          nameAr: existing.nameAr || item.name,
          nameEn: existing.nameEn || item.englishName,
        });
      } else {
        byId.set(item.identifier, {
          id: item.identifier,
          nameAr: item.name,
          nameEn: item.englishName,
          language: item.language || 'ar',
          bitrate: 128,
        });
      }
    }
  } catch {
    // Graceful fallback to curated EveryAyah + AlQuran.cloud list
  }

  const list = Array.from(byId.values());
  writeLocalCache(cacheKey, list);
  return list;
}

export function resolveAyahAudioUrls(params: {
  reciterId: string;
  globalAyahNumber: number;
  surahNumber: number;
  ayahInSurah: number;
  everyAyahFolder?: string;
}): string[] {
  const { reciterId, globalAyahNumber, surahNumber, ayahInSurah, everyAyahFolder } = params;
  const urls: string[] = [
    `https://cdn.islamic.network/quran/audio/128/${reciterId}/${globalAyahNumber}.mp3`,
    `https://cdn.islamic.network/quran/audio/64/${reciterId}/${globalAyahNumber}.mp3`,
  ];
  const matched =
    everyAyahFolder ??
    CURATED_EVERYAYAH_RECITERS.find((r) => r.id === reciterId)?.everyAyahFolder;
  if (matched) {
    const s = String(surahNumber).padStart(3, '0');
    const a = String(ayahInSurah).padStart(3, '0');
    urls.push(`https://everyayah.com/data/${matched}/${s}${a}.mp3`);
  }
  return urls;
}

// ---------------------------------------------------------------------------
// 90+ Languages & Translations (`fawazahmed0/quran-api`)
// ---------------------------------------------------------------------------
const CURATED_FALLBACK_LANGUAGES: readonly QuranLanguageEdition[] = [
  { editionKey: 'arabic-uthmani', languageCode: 'ar', languageName: 'العربية (الرسم العثماني)', authorName: 'مصحف المدينة المنورة', direction: 'rtl' },
  { editionKey: 'eng-sahih', languageCode: 'en', languageName: 'English', authorName: 'Saheeh International', direction: 'ltr' },
  { editionKey: 'fra-muhammadhamidul', languageCode: 'fr', languageName: 'Français', authorName: 'Muhammad Hamidullah', direction: 'ltr' },
  { editionKey: 'spa-juliocortes', languageCode: 'es', languageName: 'Español', authorName: 'Julio Cortes', direction: 'ltr' },
  { editionKey: 'deu-bubenheim', languageCode: 'de', languageName: 'Deutsch', authorName: 'Bubenheim & Elyas', direction: 'ltr' },
  { editionKey: 'tur-diyanetisleri', languageCode: 'tr', languageName: 'Türkçe', authorName: 'Diyanet İşleri', direction: 'ltr' },
  { editionKey: 'urd-abulaalamaududi', languageCode: 'ur', languageName: 'اردو', authorName: 'Abul Ala Maududi', direction: 'rtl' },
  { editionKey: 'ind-indonesianminis', languageCode: 'id', languageName: 'Bahasa Indonesia', authorName: 'Indonesian Ministry', direction: 'ltr' },
];

export async function fetchAllQuranLanguages(signal?: AbortSignal): Promise<QuranLanguageEdition[]> {
  const cacheKey = 'languages:v1';
  const cached = readLocalCache<QuranLanguageEdition[]>(cacheKey);
  if (cached && cached.length > 0) return cached;

  const editions: QuranLanguageEdition[] = [CURATED_FALLBACK_LANGUAGES[0]];

  try {
    const raw = await fetchJsonWithTimeout<
      Record<
        string,
        {
          name?: string;
          author?: string;
          language?: string;
          direction?: string;
        }
      >
    >('https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions.min.json', 10000, signal);

    const seenLangs = new Set<string>(['arabic-uthmani']);
    for (const [key, info] of Object.entries(raw)) {
      if (!info || !info.language) continue;
      // Pick one clean non-latin-transliteration primary edition per language (plus top variants)
      if (key.endsWith('-la') || key.endsWith('-lad')) continue;
      const langNorm = info.language.trim();
      if (seenLangs.has(langNorm)) continue;
      seenLangs.add(langNorm);
      editions.push({
        editionKey: key,
        languageCode: key.split('-')[0] || 'en',
        languageName: langNorm,
        authorName: info.author || info.name || key,
        direction: info.direction === 'rtl' ? 'rtl' : 'ltr',
      });
    }

    writeLocalCache(cacheKey, editions);
    return editions;
  } catch {
    return [...CURATED_FALLBACK_LANGUAGES];
  }
}

// ---------------------------------------------------------------------------
// Classical Tafsir Fetcher (`spa5k/tafsir_api` + AlQuran.cloud fallback)
// ---------------------------------------------------------------------------
export async function fetchAyahTafsir(
  bookId: TafsirBookId,
  surahNo: number,
  ayahNo: number,
  signal?: AbortSignal,
): Promise<TafsirAyahResult> {
  const book = getTafsirBookSpec(bookId);
  const cacheKey = `tafsir:${book.id}:${surahNo}:${ayahNo}`;
  const cached = readLocalCache<TafsirAyahResult>(cacheKey);
  if (cached) return cached;

  // 1. Primary: spa5k ayah JSON
  const ayahUrl = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${book.spa5kSlug}/${surahNo}/${ayahNo}.json`;
  try {
    const data = await fetchJsonWithTimeout<{ text?: string }>(ayahUrl, 8500, signal);
    if (data?.text && data.text.trim().length > 0) {
      const result: TafsirAyahResult = {
        bookId: book.id,
        bookTitleAr: book.titleAr,
        authorAr: book.authorAr,
        surahNumber: surahNo,
        ayahNumber: ayahNo,
        text: data.text.trim(),
        source: 'spa5k',
      };
      writeLocalCache(cacheKey, result);
      return result;
    }
  } catch {
    // Continue to surah file fallback
  }

  // 2. Fallback: spa5k whole surah JSON
  const surahUrl = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${book.spa5kSlug}/${surahNo}.json`;
  try {
    const data = await fetchJsonWithTimeout<{ ayahs?: Array<{ ayah: number; text: string }> }>(
      surahUrl,
      9500,
      signal,
    );
    const hit = data?.ayahs?.find((a) => a.ayah === ayahNo);
    if (hit?.text && hit.text.trim().length > 0) {
      const result: TafsirAyahResult = {
        bookId: book.id,
        bookTitleAr: book.titleAr,
        authorAr: book.authorAr,
        surahNumber: surahNo,
        ayahNumber: ayahNo,
        text: hit.text.trim(),
        source: 'spa5k',
      };
      writeLocalCache(cacheKey, result);
      return result;
    }
  } catch {
    // Continue to AlQuran.cloud fallback
  }

  // 3. Final fallback: AlQuran.cloud tafsir edition
  const fallbackUrl = `https://api.alquran.cloud/v1/ayah/${surahNo}:${ayahNo}/${book.alquranCloudSlug}`;
  const cloud = await fetchJsonWithTimeout<{ data?: { text?: string } }>(fallbackUrl, 9000, signal);
  const text = cloud?.data?.text?.trim() || 'تعذّر تحميل نص التفسير لهذه الآية حالياً.';
  const result: TafsirAyahResult = {
    bookId: book.id,
    bookTitleAr: book.titleAr,
    authorAr: book.authorAr,
    surahNumber: surahNo,
    ayahNumber: ayahNo,
    text,
    source: 'alquran-cloud',
  };
  if (cloud?.data?.text) {
    writeLocalCache(cacheKey, result);
  }
  return result;
}

export async function fetchSurahWithTafsir(
  bookId: TafsirBookId,
  surahNo: number,
  signal?: AbortSignal,
): Promise<SurahTafsirVerseItem[]> {
  const book = getTafsirBookSpec(bookId);
  const surahMeta = getSurahByNumber(surahNo);
  const combinedCacheKey = `surah-tafsir-full:${book.id}:${surahNo}`;
  const cachedCombined = readLocalCache<SurahTafsirVerseItem[]>(combinedCacheKey);
  if (cachedCombined && cachedCombined.length > 0) {
    return cachedCombined;
  }

  // 1. Fetch full Surah Uthmani verses
  const surahUthmaniKey = `surah-uthmani:${surahNo}`;
  let ayahsList = readLocalCache<QuranAyahItem[]>(surahUthmaniKey);

  if (!ayahsList || ayahsList.length === 0) {
    const res = await fetchJsonWithTimeout<{
      data?: {
        number: number;
        ayahs: Array<{
          number: number;
          text: string;
          numberInSurah: number;
          juz: number;
          page: number;
          hizbQuarter: number;
          sajda: boolean | object;
        }>;
      };
    }>(
      `https://api.alquran.cloud/v1/surah/${surahNo}/quran-uthmani-quran-academy`,
      10000,
      signal,
    );

    const rawAyahs = res.data?.ayahs ?? [];
    ayahsList = rawAyahs.map((item) => ({
      globalNumber: item.number,
      surahNumber: surahNo,
      surahArabicName: surahMeta.arabicName,
      surahEnglishName: surahMeta.englishName,
      surahRevelationType: surahMeta.revelationType,
      ayahInSurah: item.numberInSurah,
      textUthmani: stripInlineBasmala(item.text, surahNo, item.numberInSurah),
      juz: item.juz,
      hizbQuarter: item.hizbQuarter,
      page: item.page,
      sajdah: Boolean(item.sajda),
      isSurahStart: item.numberInSurah === 1,
    }));

    if (ayahsList.length > 0) {
      writeLocalCache(surahUthmaniKey, ayahsList);
    }
  }

  // 2. Fetch full Surah Tafsir (primary: spa5k whole-surah JSON, fallback: AlQuran.cloud surah edition)
  const tafsirMap = new Map<number, string>();
  const spa5kSurahUrl = `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${book.spa5kSlug}/${surahNo}.json`;

  try {
    const data = await fetchJsonWithTimeout<{ ayahs?: Array<{ ayah: number; text: string }> }>(
      spa5kSurahUrl,
      10000,
      signal,
    );
    for (const entry of data.ayahs ?? []) {
      if (entry.ayah && entry.text) {
        tafsirMap.set(entry.ayah, entry.text.trim());
      }
    }
  } catch {
    // Fallback to AlQuran.cloud surah tafsir edition
  }

  if (tafsirMap.size === 0) {
    try {
      const cloudRes = await fetchJsonWithTimeout<{
        data?: { ayahs?: Array<{ numberInSurah: number; text: string }> };
      }>(`https://api.alquran.cloud/v1/surah/${surahNo}/${book.alquranCloudSlug}`, 10000, signal);
      for (const entry of cloudRes.data?.ayahs ?? []) {
        if (entry.numberInSurah && entry.text) {
          tafsirMap.set(entry.numberInSurah, entry.text.trim());
        }
      }
    } catch {
      // Handled per-ayah below if needed
    }
  }

  const items: SurahTafsirVerseItem[] = ayahsList.map((ayah) => ({
    ayah,
    tafsirText:
      tafsirMap.get(ayah.ayahInSurah) ||
      'اضغط على الآية لإعادة جلب نص التفسير الكامل من المصدر.',
  }));

  if (items.length > 0 && tafsirMap.size > 0) {
    writeLocalCache(combinedCacheKey, items);
  }

  return items;
}

// ---------------------------------------------------------------------------
// Global Quran Search (Surahs + `surah:ayah` + Page 1-604 + Full-Text)
// ---------------------------------------------------------------------------
export async function searchQuranVerses(
  rawQuery: string,
  signal?: AbortSignal,
): Promise<QuranSearchHit[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const hits: QuranSearchHit[] = [];

  // 1. Direct page number (1..604)
  if (/^\d{1,3}$/.test(query)) {
    const p = Number(query);
    if (p >= 1 && p <= TOTAL_MUSHAF_PAGES) {
      const surah = QURAN_SURAH_META.reduce(
        (acc, s) => (s.startPage <= p ? s : acc),
        QURAN_SURAH_META[0],
      );
      hits.push({
        surahNumber: surah.number,
        ayahNumber: 1,
        surahArabicName: surah.arabicName,
        page: p,
        text: `الانتقال إلى الصفحة ${p} — سورة ${surah.arabicName}`,
        matchType: 'page',
      });
    }
  }

  // 2. Direct Surah:Ayah reference (e.g. `2:255` or `18:10`)
  const refMatch = query.match(/^(\d{1,3})\s*[:\-]\s*(\d{1,3})$/);
  if (refMatch) {
    const surahNo = Number(refMatch[1]);
    const ayahNo = Number(refMatch[2]);
    if (surahNo >= 1 && surahNo <= 114 && ayahNo >= 1) {
      const surahMeta = getSurahByNumber(surahNo);
      const boundedAyah = Math.min(ayahNo, surahMeta.ayahCount);
      try {
        const res = await fetchJsonWithTimeout<{
          data?: { number: number; page: number; text: string };
        }>(`https://api.alquran.cloud/v1/ayah/${surahNo}:${boundedAyah}/quran-uthmani-quran-academy`, 7500, signal);
        if (res.data) {
          hits.push({
            surahNumber: surahNo,
            ayahNumber: boundedAyah,
            globalNumber: res.data.number,
            surahArabicName: surahMeta.arabicName,
            page: res.data.page,
            text: res.data.text,
            matchType: 'reference',
          });
          return hits;
        }
      } catch {
        hits.push({
          surahNumber: surahNo,
          ayahNumber: boundedAyah,
          surahArabicName: surahMeta.arabicName,
          page: surahMeta.startPage,
          text: `سورة ${surahMeta.arabicName} — الآية ${boundedAyah}`,
          matchType: 'reference',
        });
        return hits;
      }
    }
  }

  // 3. Instant local Surah name match
  const normQuery = normalizeArabicForSearch(query);
  for (const s of QURAN_SURAH_META) {
    const normAr = normalizeArabicForSearch(s.arabicName);
    const normEn = s.englishName.toLowerCase();
    if (normAr.includes(normQuery) || normEn.includes(normQuery) || String(s.number) === query) {
      hits.push({
        surahNumber: s.number,
        ayahNumber: 1,
        surahArabicName: s.arabicName,
        page: s.startPage,
        text: `سورة ${s.arabicName} (${s.englishName}) — صفحة ${s.startPage}`,
        matchType: 'surah',
      });
    }
    if (hits.length >= 6) break;
  }

  // 4. Full-text Ayah search when query has >= 3 chars
  if (normQuery.length >= 3) {
    const isArabic = /[\u0600-\u06FF]/.test(query);
    const searchEdition = isArabic ? 'quran-simple-clean' : 'en.asad';
    try {
      const encoded = encodeURIComponent(isArabic ? query.replace(/[\u064B-\u065F\u0670]/g, '') : query);
      const res = await fetchJsonWithTimeout<{
        data?: {
          matches?: Array<{
            number: number;
            text: string;
            numberInSurah: number;
            page?: number;
            surah: { number: number; name: string };
          }>;
        };
      }>(`https://api.alquran.cloud/v1/search/${encoded}/all/${searchEdition}`, 9000, signal);

      const matches = res?.data?.matches ?? [];
      for (const m of matches.slice(0, 18)) {
        const surahMeta = getSurahByNumber(m.surah.number);
        hits.push({
          surahNumber: m.surah.number,
          ayahNumber: m.numberInSurah,
          globalNumber: m.number,
          surahArabicName: surahMeta.arabicName,
          page: m.page ?? surahMeta.startPage,
          text: m.text,
          matchType: 'ayah',
        });
      }
    } catch {
      // Surahs/direct reference matches already returned above
    }
  }

  return hits;
}
