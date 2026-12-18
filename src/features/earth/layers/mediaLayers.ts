/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Live News 24/7 (20+ world capitals, played via existing hls.js)
 * + Geolocated World Radio pins (Radio-Browser API, tuned directly into NL useRadioPlayer + NotchIsland).
 */

import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import {
  fetchCountryChannels as fetchNlTvCountryChannels,
  type TvChannel,
} from '../../../components/NlTv/iptvHelper';
import { searchRadioStations } from '../../radio/services/radioBrowserService';
import type { RadioStation } from '../../radio/types/radio.types';
import type {
  EarthCountryTvHub,
  EarthLiveNewsChannel,
  EarthRadioPin,
} from '../types/earth.types';
import { isSafeHttpUrl } from '../services/earthApiService';

export type { TvChannel };

/**
 * Wraps an HLS (.m3u8) or HTTP audio stream through the Cloudflare Worker `/proxy?url=...`
 * manifest-rewriting endpoint so browser CORS blocks and Mixed-Content errors are eliminated.
 */
export function buildWorkerStreamProxyUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || !isSafeHttpUrl(trimmed)) return trimmed;
  if (trimmed.startsWith(`${WORKER_STUDIO_BASE}/proxy?`)) return trimmed;
  return `${WORKER_STUDIO_BASE}/proxy?url=${encodeURIComponent(trimmed)}`;
}

/** Legacy Worker `/proxy?videoUrl=...` compatibility fallback for older deployed workers. */
export function buildLegacyWorkerStreamProxyUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || !isSafeHttpUrl(trimmed)) return trimmed;
  if (trimmed.startsWith(`${WORKER_STUDIO_BASE}/proxy?`)) return trimmed;
  let referer = '';
  try {
    referer = `${new URL(trimmed).origin}/`;
  } catch {
    referer = '';
  }
  const qs = new URLSearchParams({ videoUrl: trimmed });
  if (referer) qs.set('referer', referer);
  return `${WORKER_STUDIO_BASE}/proxy?${qs.toString()}`;
}

/** Upgrades cleartext `http://` radio streams through the Worker's HTTPS stream proxy. */
export function resolveRadioPlayableUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^http:\/\//i.test(trimmed)) {
    return buildWorkerStreamProxyUrl(trimmed);
  }
  return trimmed;
}

function makeCountryTvHub(
  countryCode: string,
  countryNameAr: string,
  countryNameEn: string,
  flag: string,
  lat: number,
  lon: number,
  channelCountHint?: number,
): EarthCountryTvHub {
  const cc = countryCode.toUpperCase();
  return {
    id: `tv-country-${cc.toLowerCase()}`,
    countryCode: cc,
    countryNameAr,
    countryNameEn,
    flag,
    lat,
    lon,
    m3uUrl: `https://iptv-org.github.io/iptv/countries/${cc.toLowerCase()}.m3u`,
    channelCountHint,
  };
}

/**
 * Phase 10 — 84 World Country TV Hubs synced with `/nl-tv` (`iptv-org.github.io/iptv/countries/${cc}.m3u`).
 * Clicking any country pin on the globe opens all live TV channels from that country!
 */
export const WORLD_COUNTRY_TV_HUBS: readonly EarthCountryTvHub[] = [
  // Arab World & MENA
  makeCountryTvHub('MA', 'المغرب', 'Morocco', '🇲🇦', 33.9716, -6.8498, 45),
  makeCountryTvHub('DZ', 'الجزائر', 'Algeria', '🇩🇿', 36.7538, 3.0588, 38),
  makeCountryTvHub('TN', 'تونس', 'Tunisia', '🇹🇳', 36.8065, 10.1815, 25),
  makeCountryTvHub('LY', 'ليبيا', 'Libya', '🇱🇾', 32.8872, 13.1913, 22),
  makeCountryTvHub('EG', 'مصر', 'Egypt', '🇪🇬', 30.0444, 31.2357, 70),
  makeCountryTvHub('SA', 'السعودية', 'Saudi Arabia', '🇸🇦', 24.7136, 46.6753, 80),
  makeCountryTvHub('AE', 'الإمارات', 'United Arab Emirates', '🇦🇪', 24.4539, 54.3773, 65),
  makeCountryTvHub('QA', 'قطر', 'Qatar', '🇶🇦', 25.2854, 51.531, 30),
  makeCountryTvHub('KW', 'الكويت', 'Kuwait', '🇰🇼', 29.3759, 47.9774, 24),
  makeCountryTvHub('BH', 'البحرين', 'Bahrain', '🇧🇭', 26.2285, 50.586, 12),
  makeCountryTvHub('OM', 'عُمان', 'Oman', '🇴🇲', 23.588, 58.3829, 15),
  makeCountryTvHub('JO', 'الأردن', 'Jordan', '🇯🇴', 31.9454, 35.9284, 30),
  makeCountryTvHub('LB', 'لبنان', 'Lebanon', '🇱🇧', 33.8938, 35.5018, 35),
  makeCountryTvHub('PS', 'فلسطين', 'Palestine', '🇵🇸', 31.7683, 35.2137, 22),
  makeCountryTvHub('SY', 'سوريا', 'Syria', '🇸🇾', 33.5138, 36.2765, 24),
  makeCountryTvHub('IQ', 'العراق', 'Iraq', '🇮🇶', 33.3152, 44.3661, 55),
  makeCountryTvHub('YE', 'اليمن', 'Yemen', '🇾🇪', 15.3694, 44.191, 18),
  makeCountryTvHub('SD', 'السودان', 'Sudan', '🇸🇩', 15.5007, 32.5599, 16),
  makeCountryTvHub('MR', 'موريتانيا', 'Mauritania', '🇲🇷', 18.0735, -15.9582, 10),
  // Europe
  makeCountryTvHub('FR', 'فرنسا', 'France', '🇫🇷', 48.8566, 2.3522, 160),
  makeCountryTvHub('ES', 'إسبانيا', 'Spain', '🇪🇸', 40.4168, -3.7038, 190),
  makeCountryTvHub('GB', 'المملكة المتحدة', 'United Kingdom', '🇬🇧', 51.5074, -0.1278, 140),
  makeCountryTvHub('DE', 'ألمانيا', 'Germany', '🇩🇪', 52.52, 13.405, 175),
  makeCountryTvHub('IT', 'إيطاليا', 'Italy', '🇮🇹', 41.9028, 12.4964, 150),
  makeCountryTvHub('TR', 'تركيا', 'Turkey', '🇹🇷', 39.9334, 32.8597, 130),
  makeCountryTvHub('NL', 'هولندا', 'Netherlands', '🇳🇱', 52.3676, 4.9041, 65),
  makeCountryTvHub('BE', 'بلجيكا', 'Belgium', '🇧🇪', 50.8503, 4.3517, 45),
  makeCountryTvHub('CH', 'سويسرا', 'Switzerland', '🇨🇭', 46.948, 7.4474, 48),
  makeCountryTvHub('AT', 'النمسا', 'Austria', '🇦🇹', 48.2082, 16.3738, 40),
  makeCountryTvHub('SE', 'السويد', 'Sweden', '🇸🇪', 59.3293, 18.0686, 45),
  makeCountryTvHub('NO', 'النرويج', 'Norway', '🇳🇴', 59.9139, 10.7522, 32),
  makeCountryTvHub('DK', 'الدنمارك', 'Denmark', '🇩🇰', 55.6761, 12.5683, 28),
  makeCountryTvHub('FI', 'فنلندا', 'Finland', '🇫🇮', 60.1699, 24.9384, 24),
  makeCountryTvHub('PL', 'بولندا', 'Poland', '🇵🇱', 52.2297, 21.0122, 85),
  makeCountryTvHub('GR', 'اليونان', 'Greece', '🇬🇷', 37.9838, 23.7275, 75),
  makeCountryTvHub('PT', 'البرتغال', 'Portugal', '🇵🇹', 38.7223, -9.1393, 48),
  makeCountryTvHub('IE', 'أيرلندا', 'Ireland', '🇮🇪', 53.3498, -6.2603, 25),
  makeCountryTvHub('CZ', 'التشيك', 'Czechia', '🇨🇿', 50.0755, 14.4378, 35),
  makeCountryTvHub('RO', 'رومانيا', 'Romania', '🇷🇴', 44.4268, 26.1025, 60),
  makeCountryTvHub('HU', 'المجر', 'Hungary', '🇭🇺', 47.4979, 19.0402, 42),
  makeCountryTvHub('UA', 'أوكرانيا', 'Ukraine', '🇺🇦', 50.4501, 30.5234, 70),
  makeCountryTvHub('RU', 'روسيا', 'Russia', '🇷🇺', 55.7558, 37.6173, 220),
  makeCountryTvHub('HR', 'كرواتيا', 'Croatia', '🇭🇷', 45.815, 15.9819, 25),
  makeCountryTvHub('RS', 'صربيا', 'Serbia', '🇷🇸', 44.7866, 20.4489, 32),
  makeCountryTvHub('BG', 'بلغاريا', 'Bulgaria', '🇧🇬', 42.6977, 23.3219, 30),
  makeCountryTvHub('IS', 'آيسلندا', 'Iceland', '🇮🇸', 64.1466, -21.9426, 10),
  // Americas
  makeCountryTvHub('US', 'الولايات المتحدة', 'United States', '🇺🇸', 38.9072, -77.0369, 450),
  makeCountryTvHub('CA', 'كندا', 'Canada', '🇨🇦', 45.4215, -75.6972, 120),
  makeCountryTvHub('MX', 'المكسيك', 'Mexico', '🇲🇽', 19.4326, -99.1332, 130),
  makeCountryTvHub('BR', 'البرازيل', 'Brazil', '🇧🇷', -15.7975, -47.8919, 180),
  makeCountryTvHub('AR', 'الأرجنتين', 'Argentina', '🇦🇷', -34.6037, -58.3816, 110),
  makeCountryTvHub('CO', 'كولومبيا', 'Colombia', '🇨🇴', 4.711, -74.0721, 75),
  makeCountryTvHub('CL', 'تشيلي', 'Chile', '🇨🇱', -33.4489, -70.6693, 65),
  makeCountryTvHub('PE', 'بيرو', 'Peru', '🇵🇪', -12.0464, -77.0428, 60),
  makeCountryTvHub('VE', 'فنزويلا', 'Venezuela', '🇻🇪', 10.4806, -66.9036, 40),
  makeCountryTvHub('EC', 'الإكوادور', 'Ecuador', '🇪🇨', -0.1807, -78.4678, 35),
  makeCountryTvHub('DO', 'الدومينيكان', 'Dominican Republic', '🇩🇴', 18.4861, -69.9312, 42),
  makeCountryTvHub('CU', 'كوبا', 'Cuba', '🇨🇺', 23.1136, -82.3666, 12),
  // Asia & Oceania
  makeCountryTvHub('JP', 'اليابان', 'Japan', '🇯🇵', 35.6762, 139.6503, 75),
  makeCountryTvHub('KR', 'كوريا الجنوبية', 'South Korea', '🇰🇷', 37.5665, 126.978, 90),
  makeCountryTvHub('CN', 'الصين', 'China', '🇨🇳', 39.9042, 116.4074, 240),
  makeCountryTvHub('TW', 'تايوان', 'Taiwan', '🇹🇼', 25.033, 121.5654, 65),
  makeCountryTvHub('HK', 'هونغ كونغ', 'Hong Kong', '🇭🇰', 22.3193, 114.1694, 30),
  makeCountryTvHub('IN', 'الهند', 'India', '🇮🇳', 28.6139, 77.209, 260),
  makeCountryTvHub('PK', 'باكستان', 'Pakistan', '🇵🇰', 33.6844, 73.0479, 55),
  makeCountryTvHub('ID', 'إندونيسيا', 'Indonesia', '🇮🇩', -6.2088, 106.8456, 95),
  makeCountryTvHub('MY', 'ماليزيا', 'Malaysia', '🇲🇾', 3.139, 101.6869, 32),
  makeCountryTvHub('SG', 'سنغافورة', 'Singapore', '🇸🇬', 1.3521, 103.8198, 20),
  makeCountryTvHub('TH', 'تايلاند', 'Thailand', '🇹🇭', 13.7563, 100.5018, 50),
  makeCountryTvHub('VN', 'فيتنام', 'Vietnam', '🇻🇳', 21.0278, 105.8342, 48),
  makeCountryTvHub('PH', 'الفلبين', 'Philippines', '🇵🇭', 14.5995, 120.9842, 42),
  makeCountryTvHub('IR', 'إيران', 'Iran', '🇮🇷', 35.6892, 51.389, 70),
  makeCountryTvHub('KZ', 'كازاخستان', 'Kazakhstan', '🇰🇿', 51.1605, 71.4704, 30),
  makeCountryTvHub('AZ', 'أذربيجان', 'Azerbaijan', '🇦🇿', 40.4093, 49.8671, 22),
  makeCountryTvHub('GE', 'جورجيا', 'Georgia', '🇬🇪', 41.7151, 44.8271, 22),
  makeCountryTvHub('AM', 'أرمينيا', 'Armenia', '🇦🇲', 40.1792, 44.4991, 20),
  makeCountryTvHub('AU', 'أستراليا', 'Australia', '🇦🇺', -33.8688, 151.2093, 70),
  makeCountryTvHub('NZ', 'نيوزيلندا', 'New Zealand', '🇳🇿', -41.2865, 174.7762, 24),
  // Sub-Saharan Africa
  makeCountryTvHub('ZA', 'جنوب إفريقيا', 'South Africa', '🇿🇦', -25.7479, 28.2293, 38),
  makeCountryTvHub('NG', 'نيجيريا', 'Nigeria', '🇳🇬', 9.0765, 7.3986, 40),
  makeCountryTvHub('KE', 'كينيا', 'Kenya', '🇰🇪', -1.2921, 36.8219, 25),
  makeCountryTvHub('SN', 'السنغال', 'Senegal', '🇸🇳', 14.7167, -17.4677, 18),
  makeCountryTvHub('GH', 'غانا', 'Ghana', '🇬🇭', 5.6037, -0.187, 22),
  makeCountryTvHub('ET', 'إثيوبيا', 'Ethiopia', '🇪🇹', 9.03, 38.74, 16),
];

const countryTvChannelsCache = new Map<string, { fetchedAt: number; channels: TvChannel[] }>();

/**
 * Fetches & caches all `/nl-tv` live IPTV channels for a country code via `iptvHelper`.
 */
export async function fetchCountryTvChannels(
  countryCode: string,
  signal?: AbortSignal,
): Promise<TvChannel[]> {
  const code = countryCode.trim().toUpperCase();
  if (!code) return [];
  const cached = countryTvChannelsCache.get(code);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.channels;
  }
  const raw = await fetchNlTvCountryChannels(code, signal);
  const channels = raw.filter((ch) => isSafeHttpUrl(ch.url));
  countryTvChannelsCache.set(code, { fetchedAt: Date.now(), channels });
  return channels;
}

export const GLOBAL_LIVE_NEWS_CHANNELS: readonly EarthLiveNewsChannel[] = [
  {
    id: 'news-aljazeera-ar',
    name: 'الجزيرة مباشر · Al Jazeera Arabic',
    city: 'الدوحة',
    country: 'قطر',
    language: 'AR',
    lat: 25.2854,
    lon: 51.531,
    streamUrl: 'https://live-hls-web-aja.getaj.net/AJA/index.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCfiwzLy-8yKzIbsmZTzxDgw&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@aljazeera/live',
  },
  {
    id: 'news-aljazeera-en',
    name: 'Al Jazeera English',
    city: 'Doha',
    country: 'Qatar',
    language: 'EN',
    lat: 25.32,
    lon: 51.49,
    streamUrl: 'https://live-hls-web-aje.getaj.net/AJE/index.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCNye-wNBqNL5ZzHSJj3l8Bg&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@AlJazeeraEnglish/live',
  },
  {
    id: 'news-alarabiya',
    name: 'العربية · Al Arabiya',
    city: 'الرياض',
    country: 'السعودية',
    language: 'AR',
    lat: 24.7136,
    lon: 46.6753,
    streamUrl: 'https://live.alarabiya.net/alarabiapublish/alarabiya.smil/playlist.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCahpxixMCwoPOceWs6ULE6w&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@AlArabiya/live',
  },
  {
    id: 'news-alhadath',
    name: 'الحدث · Al Hadath',
    city: 'الرياض',
    country: 'السعودية',
    language: 'AR',
    lat: 24.64,
    lon: 46.77,
    streamUrl: 'https://av.alarabiya.net/alarabiapublish/alhadath.smil/playlist.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCrj5BGAhtWxDfqbza9T9hqA&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@AlHadath/live',
  },
  {
    id: 'news-skynews-ar',
    name: 'سكاي نيوز عربية · Sky News Arabia',
    city: 'أبوظبي',
    country: 'الإمارات',
    language: 'AR',
    lat: 24.4539,
    lon: 54.3773,
    streamUrl: 'https://stream.skynewsarabia.com/hls/sna.m3u8',
    fallbackUrl: 'https://www.youtube-nocookie.com/embed/U--OjmpjF5o?autoplay=1&controls=1&rel=0',
    watchUrl: 'https://www.youtube.com/@SkyNewsArabia/live',
  },
  {
    id: 'news-medi1',
    name: 'Medi 1 TV · ميدي 1',
    city: 'طنجة',
    country: 'المغرب',
    language: 'AR/FR',
    lat: 35.7595,
    lon: -5.834,
    streamUrl: 'https://streaming1.medi1tv.com/live/smil:medi1ar.smil/playlist.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCfXlL8avQjg74WbRyksr9bQ&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@medi1tv/live',
  },
  {
    id: 'news-2m-rabat',
    name: 'الأولى / المغرب مباشر',
    city: 'الرباط',
    country: 'المغرب',
    language: 'AR',
    lat: 34.0209,
    lon: -6.8416,
    streamUrl: 'https://cdnamd-hls-globecast.akamaized.net/live/ramdisk/al_aoula_inter/hls_snrt/index.m3u8',
    watchUrl: 'https://www.alaoula.ma/live/',
  },
  {
    id: 'news-alghad-cairo',
    name: 'الغد الإخبارية · Al Ghad TV',
    city: 'القاهرة',
    country: 'مصر',
    language: 'AR',
    lat: 30.0444,
    lon: 31.2357,
    streamUrl: 'https://e1.cdn.alghad.tv/live/alghad.m3u8',
    watchUrl: 'https://www.alghad.tv/live/',
  },
  {
    id: 'news-france24-ar',
    name: 'فرانس 24 · France 24 Arabic',
    city: 'باريس',
    country: 'فرنسا',
    language: 'AR',
    lat: 48.8566,
    lon: 2.3522,
    streamUrl: 'https://live.france24.com/hls/live/2037222-b/F24_AR_HI_HLS/master.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCdTyuXgmJkG_O8_75eqej-w&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@FRANCE24Arabic/live',
  },
  {
    id: 'news-france24-en',
    name: 'France 24 English',
    city: 'Paris',
    country: 'France',
    language: 'EN',
    lat: 48.82,
    lon: 2.27,
    streamUrl: 'https://live.france24.com/hls/live/2037222-b/F24_EN_HI_HLS/master.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCQfwfSi5PsQ8ykw-KVMYFgQ&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@FRANCE24English/live',
  },
  {
    id: 'news-dw-en',
    name: 'DW News · Deutsche Welle',
    city: 'برلين',
    country: 'ألمانيا',
    language: 'EN',
    lat: 52.52,
    lon: 13.405,
    streamUrl: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UCknLrEdhRCp1aegoMqRaCZg&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@DWNews/live',
  },
  {
    id: 'news-dw-ar',
    name: 'DW عربية · Deutsche Welle Arabic',
    city: 'بون',
    country: 'ألمانيا',
    language: 'AR',
    lat: 50.7374,
    lon: 7.0982,
    streamUrl: 'https://dwamdstream103.akamaized.net/hls/live/2015526/dwstream103/index.m3u8',
    fallbackUrl:
      'https://www.youtube-nocookie.com/embed/live_stream?channel=UC30ditU55HAoQsOHHS_SI_Q&autoplay=1&rel=0',
    watchUrl: 'https://www.youtube.com/@DWArabic/live',
  },
  {
    id: 'news-euronews-en',
    name: 'Euronews English',
    city: 'بروكسل',
    country: 'بلجيكا',
    language: 'EN',
    lat: 50.8503,
    lon: 4.3517,
    streamUrl: 'https://rakuten-euronews-1-gb.samsung.wurl.tv/playlist.m3u8',
  },
  {
    id: 'news-skynews-uk',
    name: 'Sky News UK',
    city: 'لندن',
    country: 'المملكة المتحدة',
    language: 'EN',
    lat: 51.5074,
    lon: -0.1278,
    streamUrl: 'https://siloh.pluto.tv/lilo/production/SkyNews/master.m3u8',
  },
  {
    id: 'news-trt-world',
    name: 'TRT World',
    city: 'إسطنبول',
    country: 'تركيا',
    language: 'EN',
    lat: 41.0082,
    lon: 28.9784,
    streamUrl: 'https://tv-trtworld.medya.trt.com.tr/master.m3u8',
  },
  {
    id: 'news-trt-arabi',
    name: 'TRT عربي',
    city: 'أنقرة',
    country: 'تركيا',
    language: 'AR',
    lat: 39.9334,
    lon: 32.8597,
    streamUrl: 'https://tv-trtarabi.medya.trt.com.tr/master.m3u8',
  },
  {
    id: 'news-nhk-world',
    name: 'NHK World Japan',
    city: 'طوكيو',
    country: 'اليابان',
    language: 'EN',
    lat: 35.6762,
    lon: 139.6503,
    streamUrl: 'https://nhkwlive-ojp.akamaized.net/hls/live/2003459/nhkwlive-ojp-en/index.m3u8',
  },
  {
    id: 'news-arirang-seoul',
    name: 'Arirang TV Korea',
    city: 'سول',
    country: 'كوريا الجنوبية',
    language: 'EN',
    lat: 37.5665,
    lon: 126.978,
    streamUrl: 'https://amdlive-ch01-ctnd-com.akamaized.net/arirang_1ch/smil:arirang_1ch.smil/playlist.m3u8',
  },
  {
    id: 'news-cna-singapore',
    name: 'CNA · Channel NewsAsia',
    city: 'سنغافورة',
    country: 'سنغافورة',
    language: 'EN',
    lat: 1.3521,
    lon: 103.8198,
    streamUrl: 'https://d2e1asnsl7br7b.cloudfront.net/7782e205e72f43aeb4a48ec97f66ebbe/index.m3u8',
  },
  {
    id: 'news-abc-au',
    name: 'ABC News Australia',
    city: 'سيدني',
    country: 'أستراليا',
    language: 'EN',
    lat: -33.8688,
    lon: 151.2093,
    streamUrl: 'https://abc-iview-mediapackagestreams-2.akamaized.net/out/v1/6e1cc6d25ec0480ea099a5399d73bc4b/index.m3u8',
  },
  {
    id: 'news-bloomberg-nyc',
    name: 'Bloomberg Television',
    city: 'نيويورك',
    country: 'الولايات المتحدة',
    language: 'EN',
    lat: 40.7128,
    lon: -74.006,
    streamUrl: 'https://bloomberg.com/media-manifest/streams/us.m3u8',
  },
  {
    id: 'news-cbs-dc',
    name: 'CBS News 24/7',
    city: 'واشنطن',
    country: 'الولايات المتحدة',
    language: 'EN',
    lat: 38.9072,
    lon: -77.0369,
    streamUrl: 'https://cbsn-us.cbsnstream.cbsnews.com/out/v1/55a8648e8f134e82a470f83d562deeca/master.m3u8',
  },
  {
    id: 'news-africanews',
    name: 'Africanews Live',
    city: 'برازافيل',
    country: 'الكونغو',
    language: 'EN/FR',
    lat: -4.2634,
    lon: 15.2429,
    streamUrl: 'https://rakuten-africanews-1-eu.rakuten.wurl.tv/playlist.m3u8',
  },
];

const RADIO_HOSTS = [
  'https://de1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
] as const;

/**
 * Loads up to 450 geolocated world radio stations with deterministic micro-jitter
 * so stations in the same city spread smoothly instead of stacking on 1 pixel.
 */
export async function fetchGeoRadioStations(signal?: AbortSignal): Promise<EarthRadioPin[]> {
  for (const host of RADIO_HOSTS) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8500);
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const res = await fetch(
          `${host}/json/stations/search?has_geo_info=true&hidebroken=true&order=clickcount&reverse=true&limit=450`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        );
        if (!res.ok) continue;
        const list = (await res.json()) as Array<Record<string, unknown>>;
        if (!Array.isArray(list)) continue;
        const out: EarthRadioPin[] = [];
        const coordBuckets = new Map<string, number>();

        for (const s of list) {
          const baseLat = Number(s.geo_lat);
          const baseLon = Number(s.geo_long);
          const url = String(s.url_resolved || s.url || '').trim();
          if (!Number.isFinite(baseLat) || !Number.isFinite(baseLon)) continue;
          if (!isSafeHttpUrl(url)) continue;

          // Deterministic spiral micro-jitter when multiple stations share a city center
          const bucketKey = `${baseLat.toFixed(2)},${baseLon.toFixed(2)}`;
          const idxInBucket = coordBuckets.get(bucketKey) || 0;
          coordBuckets.set(bucketKey, idxInBucket + 1);

          let lat = baseLat;
          let lon = baseLon;
          if (idxInBucket > 0) {
            const angle = idxInBucket * 2.3999632; // golden angle radians
            const radiusDeg = 0.06 * Math.sqrt(idxInBucket);
            lat = Math.max(-85, Math.min(85, baseLat + Math.sin(angle) * radiusDeg));
            lon = baseLon + Math.cos(angle) * radiusDeg;
          }

          out.push({
            id: String(s.stationuuid || `rad-${out.length}`),
            name: String(s.name || 'World Radio').trim(),
            country: String(s.country || '').trim(),
            countryCode: String(s.countrycode || '').trim().toUpperCase(),
            tags: String(s.tags || '').trim(),
            bitrate: Number(s.bitrate || 0),
            codec: String(s.codec || 'MP3').trim(),
            favicon:
              typeof s.favicon === 'string' && isSafeHttpUrl(s.favicon) ? s.favicon : '',
            streamUrl: resolveRadioPlayableUrl(url),
            lat,
            lon,
          });
        }
        if (out.length > 0) return out;
      } finally {
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
    } catch {
      // Try next Radio-Browser mirror
    }
  }
  return [];
}

const countryRadioCache = new Map<string, { fetchedAt: number; stations: EarthRadioPin[] }>();

/**
 * Fetches top radio stations for a given ISO country code using NL Radio's `radioBrowserService`
 * so users can browse all stations from that country inside the radio card.
 */
export async function fetchCountryRadioStations(
  countryCode: string,
  fallbackLat = 0,
  fallbackLon = 0,
): Promise<EarthRadioPin[]> {
  const cc = countryCode.trim().toUpperCase();
  if (!cc) return [];
  const cached = countryRadioCache.get(cc);
  if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
    return cached.stations;
  }
  try {
    const stations = await searchRadioStations('', cc, 36);
    const pins: EarthRadioPin[] = stations.map((s) => ({
      id: s.stationuuid,
      name: s.name,
      country: s.country,
      countryCode: s.countryCode || cc,
      tags: Array.isArray(s.tags) ? s.tags.join(', ') : '',
      bitrate: s.bitrate,
      codec: s.codec,
      favicon: s.favicon,
      streamUrl: resolveRadioPlayableUrl(s.urlResolved),
      lat: fallbackLat,
      lon: fallbackLon,
    }));
    countryRadioCache.set(cc, { fetchedAt: Date.now(), stations: pins });
    return pins;
  } catch {
    return [];
  }
}

/** Converts an Earth Radio Pin to NL Radio's canonical `RadioStation` so it plays seamlessly in `useRadioPlayer` + `NotchIsland`. */
export function toNlRadioStation(pin: EarthRadioPin): RadioStation {
  const playableUrl = resolveRadioPlayableUrl(pin.streamUrl);
  return {
    stationuuid: pin.id,
    name: pin.name,
    urlResolved: playableUrl,
    favicon: pin.favicon || '',
    country: pin.country || 'World',
    countryCode: pin.countryCode || '',
    language: '',
    tags: pin.tags
      ? pin.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 5)
      : ['world', 'earth'],
    bitrate: pin.bitrate || 128,
    codec: pin.codec || 'MP3',
    votes: 0,
    clickcount: 0,
    hls: pin.streamUrl.toLowerCase().includes('.m3u8'),
  };
}

