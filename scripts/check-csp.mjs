// scripts/check-csp.mjs
// Verifies that every origin defined in src/config/servers.ts is present in the
// Content-Security-Policy frame-src directive across index.html (and dist/index.html when --dist is passed),
// and ensures no wildcard (* or bare https:) is used in frame-src.

import fs from 'node:fs';
import path from 'node:path';

const serversPath = path.resolve('src/config/servers.ts');
if (!fs.existsSync(serversPath)) {
  console.error('❌ Error: src/config/servers.ts not found.');
  process.exit(1);
}

const serversSource = fs.readFileSync(serversPath, 'utf8');
const originMatches = [
  ...serversSource.matchAll(/origins:\s*\[([^\]]+)\]/g),
];

const WORKER_FRAME_ORIGIN = 'https://broad-block-7bd7.nordinegb2018.workers.dev';
const extractedOrigins = new Set([WORKER_FRAME_ORIGIN]);
for (const match of originMatches) {
  const block = match[1];
  for (const strMatch of block.matchAll(/['"](https:\/\/[^'"]+)['"]/g)) {
    extractedOrigins.add(strMatch[1]);
  }
}

if (extractedOrigins.size === 0) {
  console.error('❌ Error: No server origins found in src/config/servers.ts');
  process.exit(1);
}

const includeDist = process.argv.includes('--dist');
const candidates = includeDist
  ? ['index.html', 'public/404.html', 'dist/index.html']
  : ['index.html', 'public/404.html'];

const htmlTargets = candidates.filter((file) => fs.existsSync(path.resolve(file)));

let hasFailure = false;

for (const relPath of htmlTargets) {
  const fullPath = path.resolve(relPath);
  const html = fs.readFileSync(fullPath, 'utf8');
  const cspMetaMatch = html.match(
    /<meta\s+http-equiv=(["'])Content-Security-Policy\1[^>]*content=(["'])([\s\S]*?)\2[^>]*>/i,
  );

  if (!cspMetaMatch) {
    if (relPath === 'index.html' || relPath === 'dist/index.html') {
      console.error(`❌ Error: Missing Content-Security-Policy meta tag in ${relPath}`);
      hasFailure = true;
    }
    continue;
  }

  const cspContent = cspMetaMatch[3];
  const frameSrcMatch = cspContent.match(/(?:frame-src|child-src)\s+([^;]+);/);
  if (!frameSrcMatch) {
    console.error(`❌ Error: Missing frame-src directive in ${relPath}`);
    hasFailure = true;
    continue;
  }

  const tokens = frameSrcMatch[1]
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.includes('*') || tokens.includes('https:') || tokens.includes('http:')) {
    console.error(
      `❌ Security Error in ${relPath}: Wildcard (* or bare https:) is forbidden in frame-src.`,
    );
    hasFailure = true;
  }

  const missing = [...extractedOrigins].filter((origin) => !tokens.includes(origin));
  if (missing.length > 0) {
    console.error(
      `❌ CSP Mismatch in ${relPath}: Missing frame-src origins: ${missing.join(', ')}`,
    );
    hasFailure = true;
  } else {
    console.log(
      `✅ CSP frame-src verified in ${relPath} (${extractedOrigins.size} server origins present).`,
    );
  }

  const requiredImgOrigins = [
    'https://uploads.mangadex.org',
    'https://*.mangadex.network',
    'https://flagcdn.com',
    'https://images.unsplash.com',
    'https://images.pexels.com',
    'https://videos.pexels.com',
    'https://cdn.pixabay.com',
    'https://pixabay.com',
    'https://assets.fanart.tv',
    'https://*.mzstatic.com',
    'https://cesium.com',
    'https://server.arcgisonline.com',
    'https://tiles.openfreemap.org',
    'https://tilecache.rainviewer.com',
    WORKER_FRAME_ORIGIN,
    'https://huggingface.co',
    'https://cdn-lfs.huggingface.co',
    'https://cdn-lfs-us-1.hf.co',
    'https://*.hf.co',
  ];
  const imgSrcMatch = cspContent.match(/img-src\s+([^;]+);/);
  if (!imgSrcMatch) {
    console.error(`❌ Error: Missing img-src directive in ${relPath}`);
    hasFailure = true;
  } else {
    const imgTokens = imgSrcMatch[1].trim().split(/\s+/).map((t) => t.trim()).filter(Boolean);
    const missingImg = requiredImgOrigins.filter((origin) => !imgTokens.includes(origin));
    if (missingImg.length > 0) {
      console.error(
        `❌ CSP Mismatch in ${relPath}: Missing img-src origins: ${missingImg.join(', ')}`,
      );
      hasFailure = true;
    } else {
      console.log(`✅ CSP img-src verified in ${relPath} (MangaDex, FlagCDN, Stock/Fanart, iTunes & Worker origins present).`);
    }
  }

  const requiredMediaOrigins = [
    'https://videos.pexels.com',
    'https://cdn.pixabay.com',
    'https://pixabay.com',
    'https://audio-ssl.itunes.apple.com',
    WORKER_FRAME_ORIGIN,
    'https://huggingface.co',
    'https://cdn-lfs.huggingface.co',
    'https://cdn-lfs-us-1.hf.co',
    'https://*.hf.co',
    'https://archive.org',
    'https://*.archive.org',
  ];
  const mediaSrcMatch = cspContent.match(/media-src\s+([^;]+);/);
  if (!mediaSrcMatch) {
    console.error(`❌ Error: Missing media-src directive in ${relPath}`);
    hasFailure = true;
  } else {
    const mediaTokens = mediaSrcMatch[1].trim().split(/\s+/).map((t) => t.trim()).filter(Boolean);
    const missingMedia = requiredMediaOrigins.filter((origin) => !mediaTokens.includes(origin));
    if (missingMedia.length > 0) {
      console.error(
        `❌ CSP Mismatch in ${relPath}: Missing media-src origins: ${missingMedia.join(', ')}`,
      );
      hasFailure = true;
    } else {
      console.log(`✅ CSP media-src verified in ${relPath} (Pexels/Pixabay video, iTunes Audio & Worker origins present).`);
    }
  }

  const requiredConnectOrigins = [
    'https://api.mangadex.org',
    'https://uploads.mangadex.org',
    'https://*.mangadex.network',
    'https://graphql.anilist.co',
    'https://api.jikan.moe',
    'https://*.api.radio-browser.info',
    'https://de1.api.radio-browser.info',
    'https://fr1.api.radio-browser.info',
    'https://at1.api.radio-browser.info',
    'https://lrclib.net',
    'https://api.aladhan.com',
    'https://api.frankfurter.dev',
    'https://open.er-api.com',
    'https://www.cheapshark.com',
    'https://itunes.apple.com',
    'https://audio-ssl.itunes.apple.com',
    'https://cesium.com',
    'https://server.arcgisonline.com',
    'https://tiles.openfreemap.org',
    'https://tilecache.rainviewer.com',
    'https://tile.googleapis.com',
    'https://api.adsbdb.com',
    'https://api.planespotters.net',
    'https://nominatim.openstreetmap.org',
    'https://ar.wikipedia.org',
    'https://en.wikipedia.org',
    'https://gibs.earthdata.nasa.gov',
    WORKER_FRAME_ORIGIN,
    'https://huggingface.co',
    'https://cdn-lfs.huggingface.co',
    'https://cdn-lfs-us-1.hf.co',
    'https://*.hf.co',
    'https://archive.org',
    'https://*.archive.org',
  ];
  const connectSrcMatch = cspContent.match(/connect-src\s+([^;]+);/);
  if (!connectSrcMatch) {
    console.error(`❌ Error: Missing connect-src directive in ${relPath}`);
    hasFailure = true;
  } else {
    const connectTokens = connectSrcMatch[1].trim().split(/\s+/).map((t) => t.trim()).filter(Boolean);
    const missingConnect = requiredConnectOrigins.filter((origin) => !connectTokens.includes(origin));
    if (missingConnect.length > 0) {
      console.error(
        `❌ CSP Mismatch in ${relPath}: Missing connect-src origins: ${missingConnect.join(', ')}`,
      );
      hasFailure = true;
    } else {
      console.log(`✅ CSP connect-src verified in ${relPath} (all required API & Worker origins present).`);
    }
  }
}

if (hasFailure) {
  process.exit(1);
}
