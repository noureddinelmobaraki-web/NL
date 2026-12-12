import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { ALL_PUBLIC_ROUTES } from './seo-routes.mjs';
import { generateSeo, renderHybridRoutePage } from './seo-generate.mjs';
import { DOMAIN, DEFAULT_OG_IMAGE } from './build-constants.mjs';

test('ALL_PUBLIC_ROUTES contains all 30 unique public routes', () => {
  assert.equal(ALL_PUBLIC_ROUTES.length, 30);
  const slugs = ALL_PUBLIC_ROUTES.map((r) => r.slug);
  assert.equal(new Set(slugs).size, 30);
  for (const required of ['bg-re', 'ai-images', 'txt-to-audio', 'vid-edit', 'design', 'converter', 'sub', 'chat', 'call', 'music', 'music-battle', 'albums', 'movies', 'series', 'anime', 'cartoon', 'sharat', 'noir', 'commercials', 'tv', 'poetry', 'books', 'audiobooks', 'magazines', 'art', 'games', 'retro', 'xp', 'videos', 'about']) {
    assert.ok(slugs.includes(required), `Expected route ${required}`);
  }
});

test('renderHybridRoutePage preserves Vite scripts/CSP and replaces meta, JSON-LD, and #root', () => {
  const sampleBase = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
  <title>Old</title>
  <meta name="description" content="Old desc">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="https://example.com/" />
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://example.com/">
  <meta property="og:title" content="Old">
  <meta property="og:description" content="Old desc">
  <meta property="og:image" content="https://example.com/old.jpg">
  <meta property="og:image:alt" content="Old">
  <meta name="twitter:title" content="Old">
  <meta name="twitter:description" content="Old desc">
  <meta name="twitter:image" content="https://example.com/old.jpg">
  <meta name="twitter:image:alt" content="Old">
  <script type="application/ld+json">{"@type":"WebSite"}</script>
  <link rel="stylesheet" href="/assets/index-abc.css">
</head>
<body>
  <div id="root"><main>Old shell</main></div>
  <script type="module" src="/assets/index-abc.js"></script>
</body>
</html>`;

  const out = renderHybridRoutePage(sampleBase, {
    title: 'BG RE Test Title',
    description: 'BG RE Test Description',
    canonical: `${DOMAIN}/bg-re/`,
    ogImage: DEFAULT_OG_IMAGE,
    jsonLdBlocks: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'BG RE' }],
    rootInnerHtml: '<main><h1>BG RE</h1></main>',
    rootDataAttrs: { 'nl-song-id': '42' },
  });

  assert.match(out, /<title>BG RE Test Title<\/title>/);
  assert.match(out, /<link rel="canonical" href="https:\/\/noureddinelmobaraki\.pages\.dev\/bg-re\/" \/>/);
  assert.match(out, /<script type="module" src="\/assets\/index-abc\.js"><\/script>/);
  assert.match(out, /<link rel="stylesheet" href="\/assets\/index-abc\.css">/);
  assert.match(out, /Content-Security-Policy/);
  assert.match(out, /<div id="root" data-nl-song-id="42"><main><h1>BG RE<\/h1><\/main><\/div>/);
  assert.doesNotMatch(out, /افتح داخل NL/);
});

test('generateSeo writes all 30 hybrid routes, song pages, and clean sitemap into an isolated temp dir', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nl-seo-test-'));
  try {
    const result = generateSeo(tmpDir);
    assert.equal(result.publicRoutePages, 30);
    assert.ok(result.songPages > 0);
    assert.equal(result.sitemapUrls, 1 + 30 + result.songPages);

    const bgReHtml = fs.readFileSync(path.join(tmpDir, 'bg-re/index.html'), 'utf8');
    assert.match(bgReHtml, /WebApplication/);
    assert.match(bgReHtml, /FAQPage/);
    assert.match(bgReHtml, /BreadcrumbList/);
    assert.doesNotMatch(bgReHtml, /افتح داخل NL/);

    const sitemapXml = fs.readFileSync(path.join(tmpDir, 'sitemap.xml'), 'utf8');
    assert.equal(fs.existsSync(path.join(tmpDir, 'nl-sitemap.xml')), false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'sitemap-index.xml')), false);
    assert.match(sitemapXml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset\b/);
    assert.doesNotMatch(sitemapXml, /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/);
    assert.match(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/bg-re\//);
    assert.match(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/about\//);
    assert.doesNotMatch(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/accounts\//);
    assert.doesNotMatch(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/profile\//);
    assert.doesNotMatch(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/portrait\//);
    assert.doesNotMatch(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/portal\//);
    assert.doesNotMatch(sitemapXml, /https:\/\/noureddinelmobaraki\.pages\.dev\/liquid-glass\//);

    // Verify clean brand identity (no legacy genre or city clichés)
    const aboutHtml = fs.readFileSync(path.join(tmpDir, 'about/index.html'), 'utf8');
    const musicHtml = fs.readFileSync(path.join(tmpDir, 'music/index.html'), 'utf8');
    assert.match(aboutHtml, /Multidisciplinary Creator &amp; Independent Technologist|Multidisciplinary Creator & Independent Technologist/);
    assert.match(aboutHtml, /Somewhere in Africa/);
    assert.doesNotMatch(aboutHtml, /Casablanca|Darija Rap|Moroccan Hip-Hop|الدار البيضاء|هيب هوب/i);
    assert.doesNotMatch(musicHtml, /Casablanca|Darija Rap|Moroccan Hip-Hop|الدار البيضاء|هيب هوب/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('zero-orphan link graph: every URL in sitemap.xml is linked from at least one other generated HTML page', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nl-seo-orphans-'));
  try {
    // Copy root index.html into tmpDir so home page links participate in the crawl graph
    fs.copyFileSync(path.resolve(process.cwd(), 'index.html'), path.join(tmpDir, 'index.html'));
    generateSeo(tmpDir);

    const sitemapXml = fs.readFileSync(path.join(tmpDir, 'sitemap.xml'), 'utf8');
    const sitemapLocs = [...sitemapXml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(sitemapLocs.length >= 31, 'Expected home + 30 routes + indexed songs in sitemap.xml');

    // Collect every generated HTML file under tmpDir
    const htmlFiles = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) htmlFiles.push(full);
      }
    };
    walk(tmpDir);

    const normalizePath = (href) => {
      let clean = href.replace(new RegExp(`^${DOMAIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), '');
      clean = clean.split('#')[0].split('?')[0];
      if (!clean.startsWith('/')) clean = '/' + clean;
      if (!clean.endsWith('/')) clean += '/';
      try {
        return decodeURI(clean);
      } catch {
        return clean;
      }
    };

    const incomingCount = new Map();
    for (const loc of sitemapLocs) {
      incomingCount.set(normalizePath(loc), 0);
    }

    for (const file of htmlFiles) {
      const rel = path.relative(tmpDir, file).replace(/\\/g, '/');
      const sourcePath = rel === 'index.html'
        ? '/'
        : normalizePath('/' + rel.replace(/\/index\.html$/, '/'));
      const html = fs.readFileSync(file, 'utf8');

      // Every route & song page must expose a Related NL Pages nav
      if (rel !== 'index.html') {
        assert.match(html, /aria-label="Related NL Pages"/, `Missing Related NL Pages nav in ${rel}`);
      }

      const hrefs = [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)].map((m) => m[1]);
      for (const href of hrefs) {
        if (/^(mailto:|tel:|javascript:)/i.test(href)) continue;
        if (/^https?:\/\//i.test(href) && !href.startsWith(DOMAIN)) continue;
        const targetPath = normalizePath(href);
        if (targetPath === sourcePath) continue; // ignore self-links
        if (incomingCount.has(targetPath)) {
          incomingCount.set(targetPath, incomingCount.get(targetPath) + 1);
        }
      }
    }

    const orphans = [...incomingCount.entries()]
      .filter(([, count]) => count === 0)
      .map(([p]) => p);

    assert.deepEqual(orphans, [], `Found orphaned sitemap URLs with 0 incoming links: ${orphans.join(', ')}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
