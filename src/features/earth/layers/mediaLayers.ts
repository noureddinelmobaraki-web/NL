/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Live News 24/7 (20+ world capitals, played via existing hls.js)
 * + Geolocated World Radio pins (Radio-Browser API, tuned directly into NL useRadioPlayer + NotchIsland).
 */

import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type { RadioStation } from '../../radio/types/radio.types';
import type { EarthLiveNewsChannel, EarthRadioPin } from '../types/earth.types';
import { isSafeHttpUrl } from '../services/earthApiService';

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

export async function fetchGeoRadioStations(signal?: AbortSignal): Promise<EarthRadioPin[]> {
  for (const host of RADIO_HOSTS) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7500);
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const res = await fetch(
          `${host}/json/stations/search?has_geo_info=true&hidebroken=true&order=clickcount&reverse=true&limit=250`,
          {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          },
        );
        if (!res.ok) continue;
        const list = (await res.json()) as Array<Record<string, unknown>>;
        if (!Array.isArray(list)) continue;
        const out: EarthRadioPin[] = [];
        for (const s of list) {
          const lat = Number(s.geo_lat);
          const lon = Number(s.geo_long);
          const url = String(s.url_resolved || s.url || '').trim();
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          if (!isSafeHttpUrl(url)) continue;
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
            streamUrl: url,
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
