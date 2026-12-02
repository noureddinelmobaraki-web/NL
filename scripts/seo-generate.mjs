// scripts/seo-generate.mjs
// Build-time hybrid SPA + full-SEO static page, sitemap, and search-index generator for NL.
// Pure Node (no extra deps). Reads compiled dist/index.html, public/data/*.json, and public/lrc/*.
// Writes hybrid SPA pages for all 29 public routes + all songs into dist/ (SEO_OUT_DIR overrides)
// and mirrors sitemap.xml, sitemap-index.xml, and data/search-index.json into public/.

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { resolveBuildDate } from './build-metadata.mjs';
import { assertItemsHaveFields, assertArray, assertObject } from './build-data-validation.mjs';
import {
  ORIGIN,
  BASE,
  DOMAIN,
  ARTIST,
  ARTIST_AR,
  DEFAULT_OG_IMAGE,
  ARTIST_ALIASES,
  ARTIST_SAMEAS,
} from './build-constants.mjs';
import { ALL_PUBLIC_ROUTES } from './seo-routes.mjs';

const BUILD_DATE = resolveBuildDate();
const CWD = process.cwd();
const PUB = path.resolve(CWD, 'public');
const DATA = path.join(PUB, 'data');
const LRC = path.join(PUB, 'lrc');

const EXCLUDED_SITEMAP_SLUGS = new Set([
  'بث-تجريبي',
  '20260916-184153275',
]);

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const yt = (id, size) => 'https://i.ytimg.com/vi/' + id + '/' + size + '.jpg';

export function slugify(str, fallback) {
  const s = String(str || '')
    .normalize('NFC')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .toLowerCase()
    .replace(/[\u2019'"]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return s || fallback;
}

function lyricSnippet(lrcFile, maxLines = 5) {
  if (!lrcFile) return '';
  const p = path.join(LRC, lrcFile);
  if (!fs.existsSync(p)) return '';
  const raw = fs.readFileSync(p, 'utf8');
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\[[0-9:.]+\]/g, '').replace(/<[^>]+>/g, '').trim())
    .filter((l) => l && !/^\d+$/.test(l) && !/-->/.test(l) && !/^WEBVTT/i.test(l));
  return lines.slice(0, maxLines).join(' / ');
}

const gitLastModCache = new Map();

export function getGitLastMod(filePath) {
  const key = filePath || '__default__';
  if (gitLastModCache.has(key)) return gitLastModCache.get(key);

  const fallbackIso = String(BUILD_DATE || new Date().toISOString()).replace(/\.\d{3}Z$/, 'Z');
  if (!filePath) {
    gitLastModCache.set(key, fallbackIso);
    return fallbackIso;
  }

  let resolved = '';
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', filePath], {
      cwd: CWD,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (out) resolved = out;
  } catch {
    // Fallback to fs mtime below
  }

  if (!resolved) {
    try {
      const abs = path.resolve(CWD, filePath);
      if (fs.existsSync(abs)) {
        resolved = fs.statSync(abs).mtime.toISOString().replace(/\.\d{3}Z$/, 'Z');
      }
    } catch {
      // Fallback to BUILD_DATE below
    }
  }

  const finalVal = resolved || fallbackIso;
  gitLastModCache.set(key, finalVal);
  return finalVal;
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/<\/script>/gi, '<\\/script>');
}

function buildNavHtml(currentSlug) {
  const featured = [
    { slug: '', label: 'الرئيسية — NL Home' },
    { slug: 'bg-re', label: 'إزالة خلفية الصور (BG RE)' },
    { slug: 'ai-images', label: 'AI Images' },
    { slug: 'txt-to-audio', label: 'تحويل النص لصوت' },
    { slug: 'vid-edit', label: 'مونتاج الفيديو' },
    { slug: 'design', label: 'استوديو التصميم' },
    { slug: 'converter', label: 'محوّل الملفات' },
    { slug: 'music', label: 'NL Music' },
    { slug: 'movies', label: 'السينما' },
    { slug: 'poetry', label: 'الشعر العربي' },
    { slug: 'games', label: 'الألعاب' },
    { slug: 'about', label: 'عن نور الدين المباركي' },
  ];
  const links = featured
    .filter((item) => item.slug !== currentSlug)
    .map((item) => {
      const href = item.slug ? `${BASE}/${item.slug}/` : `${BASE}/`;
      return `<li><a href="${href}" style="color:#93c5fd">${esc(item.label)}</a></li>`;
    })
    .join('');
  return `<nav aria-label="أقسام منصة NL" style="margin-top:28px;padding-top:20px;border-top:1px solid rgba(255,255,255,0.12)"><ul style="display:flex;flex-wrap:wrap;gap:10px 18px;list-style:none;padding:0;margin:0">${links}</ul></nav>`;
}

function buildBreadcrumbLd(pageUrl, name) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'NL — الرئيسية', item: `${DOMAIN}/` },
      { '@type': 'ListItem', position: 2, name, item: pageUrl },
    ],
  };
}

function buildRouteJsonLd(route, pageUrl, extraData) {
  const graphs = [buildBreadcrumbLd(pageUrl, route.breadcrumbName || route.title)];

  if (route.schemaKind === 'tool') {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: route.h1,
      url: pageUrl,
      description: route.description,
      applicationCategory: route.applicationCategory || 'UtilitiesApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires modern web browser with JavaScript enabled',
      inLanguage: ['ar', 'en', 'fr'],
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      creator: { '@id': `${DOMAIN}/#person` },
      featureList: route.features,
      image: DEFAULT_OG_IMAGE,
    });
    if (Array.isArray(route.faqs) && route.faqs.length > 0) {
      graphs.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: route.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.q,
          acceptedAnswer: { '@type': 'Answer', text: faq.a },
        })),
      });
    }
    return graphs;
  }

  if (route.schemaKind === 'profile') {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: pageUrl,
      inLanguage: ['ar', 'en', 'fr'],
      mainEntity: {
        '@type': 'Person',
        '@id': `${DOMAIN}/#person`,
        name: ARTIST,
        alternateName: ARTIST_ALIASES,
        sameAs: ARTIST_SAMEAS,
        jobTitle: 'Rap Artist, Music Producer & Creative Technologist',
        image: DEFAULT_OG_IMAGE,
        url: `${DOMAIN}/`,
        homeLocation: { '@type': 'Place', name: 'Casablanca, Morocco' },
      },
    });
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'MusicGroup',
      '@id': `${DOMAIN}/#musicgroup`,
      name: 'NL',
      alternateName: ARTIST_ALIASES,
      member: { '@id': `${DOMAIN}/#person` },
      genre: ['Rap', 'Hip-Hop', 'Moroccan Hip-Hop', 'Darija Rap'],
      foundingLocation: { '@type': 'Place', name: 'Casablanca, Morocco' },
      url: `${DOMAIN}/`,
      sameAs: ARTIST_SAMEAS,
    });
    return graphs;
  }

  graphs.push({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: route.h1,
    description: route.description,
    url: pageUrl,
    inLanguage: ['ar', 'en', 'fr'],
    isPartOf: { '@id': `${DOMAIN}/#website` },
    about: { '@id': `${DOMAIN}/#person` },
  });

  if (extraData?.itemList?.length) {
    graphs.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      numberOfItems: extraData.itemList.length,
      itemListElement: extraData.itemList.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        ...(item.url ? { url: item.url } : {}),
      })),
    });
  }

  return graphs;
}

function buildRouteBodyHtml(route, extraData) {
  const featuresHtml = route.features?.length
    ? `<section aria-label="المميزات"><h2>أبرز المميزات</h2><ul>${route.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>`
    : '';

  const faqHtml = route.faqs?.length
    ? `<section aria-label="الأسئلة الشائعة"><h2>الأسئلة الشائعة</h2>${route.faqs
        .map(
          (faq) =>
            `<details open style="margin:10px 0"><summary style="font-weight:600">${esc(faq.q)}</summary><p style="color:#b8c0d4;margin:6px 0 0">${esc(faq.a)}</p></details>`,
        )
        .join('')}</section>`
    : '';

  let extraHtml = '';
  if (route.schemaKind === 'profile') {
    extraHtml =
      `<section aria-label="أسماء وألقاب أخرى"><h2>أسماء وألقاب معروف بها الفنان / Also Known As</h2><p style="color:#b8c0d4">${esc(ARTIST_ALIASES.join(' · '))}</p></section>` +
      `<section aria-label="المنصات الرسمية"><h2>الحسابات والمنصات الرسمية</h2><ul>${ARTIST_SAMEAS.map(
        (u) => `<li><a href="${esc(u)}" rel="me noopener noreferrer" style="color:#93c5fd">${esc(u)}</a></li>`,
      ).join('')}</ul></section>`;
  } else if (extraData?.listHtml) {
    extraHtml = extraData.listHtml;
  }

  return (
    `<main style="min-height:100vh;background:#080a14;color:#e8eaf0;font-family:system-ui,-apple-system,sans-serif;padding:40px 24px;max-width:960px;margin:0 auto;line-height:1.8">` +
    `<h1 style="font-size:1.75rem;margin:0 0 12px">${esc(route.h1)}</h1>` +
    `<p style="color:#d0d6e4;margin:0 0 10px">${esc(route.lead)}</p>` +
    (route.leadEn ? `<p lang="en" dir="ltr" style="color:#9fb0c8;margin:0 0 20px">${esc(route.leadEn)}</p>` : '') +
    featuresHtml +
    faqHtml +
    extraHtml +
    buildNavHtml(route.slug) +
    `</main>`
  );
}

/**
 * Transforms the compiled Vite SPA `dist/index.html` into a full-SEO hybrid route page:
 * keeps Vite hashed JS/CSS bundles, CSP meta, and FOUC script untouched while injecting
 * unique title, description, canonical, OG/Twitter tags, JSON-LD graphs, and semantic
 * pre-hydration HTML inside `<div id="root">`.
 */
export function renderHybridRoutePage(baseDistHtml, config) {
  const {
    title,
    description,
    canonical,
    robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogType = 'website',
    ogImage = DEFAULT_OG_IMAGE,
    ogImageAlt = title,
    jsonLdBlocks = [],
    rootInnerHtml = '',
    rootDataAttrs = {},
  } = config;

  let html = baseDistHtml;

  // Replace <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);

  // Replace or inject meta tags
  const replaceMeta = (pattern, tag) => {
    if (pattern.test(html)) {
      html = html.replace(pattern, tag);
    } else {
      html = html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
    }
  };

  replaceMeta(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${esc(robots)}">`,
  );
  replaceMeta(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${esc(description)}">`,
  );
  replaceMeta(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${esc(canonical)}" />`,
  );
  replaceMeta(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${esc(ogType)}">`,
  );
  replaceMeta(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${esc(canonical)}">`,
  );
  replaceMeta(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${esc(title)}">`,
  );
  replaceMeta(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${esc(description)}">`,
  );
  replaceMeta(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${esc(ogImage)}">`,
  );
  replaceMeta(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${esc(ogImageAlt)}">`,
  );
  replaceMeta(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${esc(title)}">`,
  );
  replaceMeta(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${esc(description)}">`,
  );
  replaceMeta(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${esc(ogImage)}">`,
  );
  replaceMeta(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="${esc(ogImageAlt)}">`,
  );

  // Replace existing JSON-LD blocks cleanly
  html = html.replace(/\s*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, '');
  if (jsonLdBlocks.length > 0) {
    const ldMarkup = jsonLdBlocks
      .map((block) => `    <script type="application/ld+json">${safeJsonLd(block)}</script>`)
      .join('\n');
    html = html.replace(/<\/head>/i, `${ldMarkup}\n  </head>`);
  }

  // Replace `<div id="root">...</div>` content + optional data-* attributes while preserving Vite script tags after it
  const dataAttrStr = Object.entries(rootDataAttrs)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
    .map(([k, v]) => ` data-${k}="${esc(v)}"`)
    .join('');

  html = html.replace(
    /<div\s+id="root"[^>]*>[\s\S]*?<\/div>(?=\s*<script\b|\s*<\/body>)/i,
    `<div id="root"${dataAttrStr}>${rootInnerHtml}</div>`,
  );

  return html;
}

function loadBaseSpaHtml(outDir) {
  const candidates = [
    path.join(outDir, 'index.html'),
    path.resolve(CWD, 'dist/index.html'),
    path.resolve(CWD, 'index.html'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  throw new Error('Could not locate compiled index.html for hybrid SEO generation.');
}

export function generateSeo(outDirOverride) {
  const OUT = outDirOverride
    ? path.resolve(outDirOverride)
    : process.env.SEO_OUT_DIR
      ? path.resolve(process.env.SEO_OUT_DIR)
      : path.resolve(CWD, 'dist');

  const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
  const write = (rel, content) => {
    const f = path.join(OUT, rel);
    ensureDir(path.dirname(f));
    fs.writeFileSync(f, content, 'utf8');
  };

  const baseDistHtml = loadBaseSpaHtml(OUT);

  // ---------- load data ----------
  const songs = readJson(path.join(DATA, 'songs.json'));
  const ytMap = fs.existsSync(path.join(DATA, 'song-youtube.json'))
    ? readJson(path.join(DATA, 'song-youtube.json'))
    : {};
  const fv = readJson(path.join(DATA, 'nl-music-fv.json'));
  const videos = readJson(path.join(DATA, 'videos.json'));
  const gamesDoc = readJson(path.join(DATA, 'games.json'));
  const games = Array.isArray(gamesDoc) ? gamesDoc : gamesDoc.games || [];

  assertItemsHaveFields(songs, ['id', 'title'], 'public/data/songs.json');
  assertObject(ytMap, 'public/data/song-youtube.json');
  assertArray(fv, 'public/data/nl-music-fv.json');
  assertArray(videos, 'public/data/videos.json');
  assertArray(games, 'public/data/games.json (.games)');

  // ---------- 1) Per-song hybrid SPA pages ----------
  const usedSlugs = new Set();
  const songUrls = [];
  const songsLastMod = getGitLastMod('public/data/songs.json');

  for (const s of songs) {
    let slug = slugify(s.title, 'song-' + s.id);
    if (usedSlugs.has(slug)) slug = slug + '-' + s.id;
    usedSlugs.add(slug);

    const encodedSlug = encodeURIComponent(slug);
    const pageUrl = `${DOMAIN}/song/${encodedSlug}/`;
    const ytid = ytMap[String(s.id)];
    const cover = ytid ? yt(ytid, 'hqdefault') : DEFAULT_OG_IMAGE;
    const snippet = lyricSnippet(s.lrcFile, 5);
    const title = `${s.title} — ${ARTIST} (${ARTIST_AR} / NL)`;
    const desc =
      `استمع إلى «${s.title}» للفنان ${ARTIST_AR} (${ARTIST} / Nordine GB / NL) — راب وهيب هوب مغربي من الدار البيضاء.` +
      (snippet ? ` كلمات: ${snippet}` : '');

    const isDraftOrTest = EXCLUDED_SITEMAP_SLUGS.has(slug);
    const robots = isDraftOrTest
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

    const songLd = {
      '@context': 'https://schema.org',
      '@type': 'MusicRecording',
      name: s.title,
      byArtist: {
        '@type': 'MusicGroup',
        '@id': `${DOMAIN}/#musicgroup`,
        name: 'NL',
        alternateName: ARTIST_ALIASES,
      },
      inLanguage: 'ar',
      url: pageUrl,
      image: cover,
      ...(ytid ? { sameAs: `https://www.youtube.com/watch?v=${ytid}` } : {}),
      potentialAction: { '@type': 'ListenAction', target: pageUrl },
    };

    const breadcrumbLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NL — الرئيسية', item: `${DOMAIN}/` },
        { '@type': 'ListItem', position: 2, name: 'NL Music', item: `${DOMAIN}/music/` },
        { '@type': 'ListItem', position: 3, name: s.title, item: pageUrl },
      ],
    };

    const songBodyHtml =
      `<main style="min-height:100vh;background:#080a14;color:#e8eaf0;font-family:system-ui,-apple-system,sans-serif;padding:40px 24px;max-width:760px;margin:0 auto;line-height:1.8">` +
      `<img src="${esc(cover)}" alt="${esc(s.title)} — ${esc(ARTIST)}" width="240" height="240" style="width:240px;height:240px;object-fit:cover;border-radius:16px;margin-bottom:16px">` +
      `<h1 style="font-size:1.75rem;margin:0 0 8px">${esc(s.title)}</h1>` +
      `<p style="color:#d0d6e4;margin:0 0 12px"><strong>${esc(ARTIST_AR)} (${esc(ARTIST)} / Nordine GB — NL)</strong> — راب وهيب هوب مستقل من الدار البيضاء، المغرب.</p>` +
      (snippet ? `<blockquote style="margin:12px 0;padding:12px 16px;border-inline-start:3px solid #60a5fa;color:#b8c0d4">${esc(snippet)}</blockquote>` : '') +
      buildNavHtml('music') +
      `</main>`;

    const songHtml = renderHybridRoutePage(baseDistHtml, {
      title,
      description: desc,
      canonical: pageUrl,
      robots,
      ogType: 'music.song',
      ogImage: cover,
      ogImageAlt: `${s.title} — ${ARTIST}`,
      jsonLdBlocks: [songLd, breadcrumbLd],
      rootInnerHtml: songBodyHtml,
      rootDataAttrs: { 'nl-song-id': String(s.id) },
    });

    write(`song/${slug}/index.html`, songHtml);

    if (!isDraftOrTest) {
      const lrcPath = s.lrcFile ? `public/lrc/${s.lrcFile}` : null;
      const lastmod = lrcPath && fs.existsSync(path.resolve(CWD, lrcPath))
        ? getGitLastMod(lrcPath)
        : songsLastMod;
      songUrls.push({ loc: pageUrl, image: cover, title: s.title, lastmod });
    }
  }

  // ---------- 2) All 29 public tool, media hub, and artist profile hybrid SPA pages ----------
  const routeExtraData = {
    music: {
      itemList: songs
        .filter((s) => !EXCLUDED_SITEMAP_SLUGS.has(slugify(s.title, 'song-' + s.id)))
        .slice(0, 60)
        .map((s) => ({
          name: s.title,
          url: `${DOMAIN}/song/${encodeURIComponent(slugify(s.title, 'song-' + s.id))}/`,
        })),
      listHtml:
        `<section aria-label="أعمال نور الدين المباركي"><h2>أغاني وإصدارات NL (${songs.length})</h2><ul style="columns:2;gap:24px;padding-inline-start:18px">` +
        songs
          .filter((s) => !EXCLUDED_SITEMAP_SLUGS.has(slugify(s.title, 'song-' + s.id)))
          .map((s) => {
            const slug = slugify(s.title, 'song-' + s.id);
            return `<li><a href="${BASE}/song/${encodeURIComponent(slug)}/" style="color:#93c5fd">${esc(s.title)}</a></li>`;
          })
          .join('') +
        `</ul></section>`,
    },
    videos: {
      itemList: videos.map((v) => ({ name: 'NL Drawing ' + String(v.id).replace(/^v/, '') })),
      listHtml:
        `<section aria-label="فيديوهات الرسم"><h2>فيديوهات الرسم (${videos.length})</h2><ul style="columns:2;gap:24px;padding-inline-start:18px">` +
        videos.map((v) => `<li>${esc('NL Drawing ' + String(v.id).replace(/^v/, ''))}</li>`).join('') +
        `</ul></section>`,
    },
    games: {
      itemList: games.map((g) => ({ name: g.title })),
      listHtml:
        `<section aria-label="الألعاب الكلاسيكية"><h2>الألعاب المتاحة (${games.length})</h2><ul style="columns:2;gap:24px;padding-inline-start:18px">` +
        games.map((g) => `<li>${esc(g.title)}</li>`).join('') +
        `</ul></section>`,
    },
  };

  const publicRouteEntries = [];
  for (const route of ALL_PUBLIC_ROUTES) {
    const pageUrl = `${DOMAIN}/${route.slug}/`;
    const extra = routeExtraData[route.slug];
    const jsonLdBlocks = buildRouteJsonLd(route, pageUrl, extra);
    const rootInnerHtml = buildRouteBodyHtml(route, extra);

    const html = renderHybridRoutePage(baseDistHtml, {
      title: route.title,
      description: route.description,
      canonical: pageUrl,
      ogType: route.schemaKind === 'profile' ? 'profile' : 'website',
      ogImage: DEFAULT_OG_IMAGE,
      ogImageAlt: route.title,
      jsonLdBlocks,
      rootInnerHtml,
    });

    write(`${route.slug}/index.html`, html);

    publicRouteEntries.push({
      loc: pageUrl,
      priority: route.priority,
      changefreq: route.changefreq,
      lastmod: getGitLastMod(route.gitSourcePath),
    });
  }

  // ---------- 3) sitemap.xml (Home + all 29 public routes + all indexed songs; excludes utility routes) ----------
  const homeLastMod = getGitLastMod('index.html');
  const sitemapUrls = [
    { loc: `${DOMAIN}/`, priority: '1.0', changefreq: 'weekly', lastmod: homeLastMod },
    ...publicRouteEntries,
    ...songUrls.map((s) => ({
      loc: s.loc,
      priority: '0.8',
      changefreq: 'monthly',
      lastmod: s.lastmod,
      image: s.image,
    })),
  ];

  const sm =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    sitemapUrls
      .map(
        (u) =>
          '  <url>\n' +
          `    <loc>${esc(u.loc)}</loc>\n` +
          `    <lastmod>${esc(u.lastmod)}</lastmod>\n` +
          `    <changefreq>${u.changefreq}</changefreq>\n` +
          `    <priority>${u.priority}</priority>` +
          (u.image ? `\n    <image:image><image:loc>${esc(u.image)}</image:loc></image:image>` : '') +
          '\n  </url>',
      )
      .join('\n') +
    '\n</urlset>\n';

  write('sitemap.xml', sm);
  write('nl-sitemap.xml', sm);

  const indexLastMod = String(BUILD_DATE || new Date().toISOString()).replace(/\.\d{3}Z$/, 'Z');
  const smi =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    `  <sitemap>\n    <loc>${DOMAIN}/nl-sitemap.xml</loc>\n    <lastmod>${esc(indexLastMod)}</lastmod>\n  </sitemap>\n` +
    '</sitemapindex>\n';

  write('sitemap-index.xml', smi);

  // ---------- 4) search-index.json (songs + library + videos + games + all 29 sections/tools) ----------
  const searchIndex = [];

  for (const route of ALL_PUBLIC_ROUTES) {
    searchIndex.push({
      id: `section-${route.slug}`,
      t: route.schemaKind === 'tool' ? 'tool' : 'section',
      title: route.searchTitle || route.breadcrumbName || route.slug,
      artist: (route.searchKeywords || []).join(' '),
      link: `${BASE}/${route.slug}/`,
      cover: '',
    });
  }

  for (const s of songs) {
    const ytid = ytMap[String(s.id)];
    const slug = slugify(s.title, 'song-' + s.id);
    searchIndex.push({
      id: 'own-' + s.id,
      t: 'song',
      title: s.title,
      artist: 'NL',
      link: `${BASE}/song/${encodeURIComponent(slug)}/`,
      cover: ytid ? yt(ytid, 'mqdefault') : '',
    });
  }

  for (const r of fv) {
    if (!r.file && !r.url && !r.src) continue;
    const fileStr = r.file || '';
    const cover =
      r.coverUrl ||
      (fileStr
        ? `${ORIGIN}/nl-audio-cdn/xp/media/nl-fv-songs/${String(fileStr).replace(/\.[^.]+$/, '.webp')}`
        : '');
    searchIndex.push({
      id: 'fv-' + r.id,
      t: 'library',
      title: r.title,
      artist: r.artist || '',
      link: `${BASE}/?song=fv-${r.id}`,
      cover,
    });
  }

  for (const v of videos) {
    searchIndex.push({
      id: v.id,
      t: 'video',
      title: 'NL Drawing ' + String(v.id).replace(/^v/, ''),
      artist: 'NL',
      link: `${BASE}/videos/`,
      cover: '',
    });
  }

  for (const g of games) {
    searchIndex.push({
      id: g.id,
      t: 'game',
      title: g.title,
      artist: '',
      link: `${BASE}/games/`,
      cover: '',
    });
  }

  const idxStr = JSON.stringify(searchIndex);
  write('data/search-index.json', idxStr);

  // Only mirror into public/ when writing to the real dist/ output (never pollute public/ during isolated temp-dir tests)
  if (!outDirOverride && !process.env.SEO_OUT_DIR) {
    fs.writeFileSync(path.join(PUB, 'sitemap.xml'), sm, 'utf8');
    fs.writeFileSync(path.join(PUB, 'nl-sitemap.xml'), sm, 'utf8');
    fs.writeFileSync(path.join(PUB, 'sitemap-index.xml'), smi, 'utf8');
    fs.writeFileSync(path.join(DATA, 'search-index.json'), idxStr, 'utf8');
  }

  return {
    songPages: songUrls.length,
    publicRoutePages: publicRouteEntries.length,
    sitemapUrls: sitemapUrls.length,
    searchRecords: searchIndex.length,
    sampleSong: songUrls[0],
    outDir: OUT,
  };
}

const isDirectRun =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  const summary = generateSeo();
  console.log(JSON.stringify(summary, null, 2));
}
