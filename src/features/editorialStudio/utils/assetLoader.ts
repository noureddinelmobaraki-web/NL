export const HF_STUDIO_ASSETS_BASE =
  'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main';

export const HF_STUDIO_MANIFEST_URL = `${HF_STUDIO_ASSETS_BASE}/manifest.json`;

export interface ManifestOverlayAsset {
  id: string;
  label: string;
  file: string;
  url: string;
  blend?: string;
  category?: string;
}

export interface ManifestFrameAsset {
  id: string;
  label: string;
  file?: string;
  url?: string;
  category?: string;
  isProcedural?: boolean;
}

export interface ManifestFontAsset {
  id: string;
  name: string;
  family: string;
  script: 'latin' | 'arabic' | 'both';
  url: string;
}

export interface StudioAssetsManifest {
  overlays: ManifestOverlayAsset[];
  frames: ManifestFrameAsset[];
  fonts: ManifestFontAsset[];
}

export const PROCEDURAL_COVER_FRAMES: ReadonlyArray<ManifestFrameAsset> = [
  { id: 'none', label: 'بدون إطار', category: 'none', isProcedural: true },
  { id: 'anim_black_mercury', label: 'فيزيائي: زئبق أسود سائل متقاطر', category: 'physics', isProcedural: true },
  { id: 'anim_crimson_blood', label: 'فيزيائي: قطرات قرمزية سائلة', category: 'physics', isProcedural: true },
  { id: 'anim_molten_gold', label: 'فيزيائي: ذهب منصهر سائل', category: 'physics', isProcedural: true },
  { id: 'anim_neon_plasma', label: 'فيزيائي: بلازما نيون وميضية', category: 'physics', isProcedural: true },
  { id: 'anim_electric_arc', label: 'فيزيائي: قوس برق كهربائي', category: 'physics', isProcedural: true },
  { id: 'anim_luminous_prism', label: 'فيزيائي: موشور ضوئي طيفي', category: 'physics', isProcedural: true },
  { id: 'liquid_glass', label: 'زجاج سائل فاخر', category: 'luxury', isProcedural: true },
  { id: 'luxury_gold', label: 'ذهبي آرت ديكو فاخر', category: 'luxury', isProcedural: true },
  { id: 'obsidian_glass', label: 'زجاج أوبسيديان داكن', category: 'luxury', isProcedural: true },
  { id: 'neon_glow', label: 'نيون متوهج محيطي', category: 'luxury', isProcedural: true },
  { id: 'liquid_chrome', label: 'كروم سائل لامع', category: 'luxury', isProcedural: true },
  { id: 'editorial_double', label: 'إطار تحريري مزدوج', category: 'luxury', isProcedural: true },
];

export const BUILTIN_LATIN_FONTS: ReadonlyArray<string> = [
  'Cinzel',
  'Cormorant Garamond',
  'Playfair Display',
  'Georgia',
  'Times New Roman',
  'Share Tech Mono',
  'Bangers',
  'Patrick Hand',
];

export const BUILTIN_ARABIC_FONTS: ReadonlyArray<string> = [
  'Cairo',
  'Readex Pro',
  'Noto Naskh Arabic',
  'Amiri',
  'Aref Ruqaa',
  'Reem Kufi',
];

const imageLoadCache = new Map<string, Promise<HTMLImageElement | null>>();
const loadedFontFamilies = new Set<string>();
let cachedManifestPromise: Promise<StudioAssetsManifest> | null = null;

export function resolveHfAssetUrl(rawUrl: string, fallbackFolder?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return rawUrl;
  }
  let clean = rawUrl.replace(/^\/+/, '');
  clean = clean.replace(/^api\/editorial\/asset\?path=/i, '');
  clean = clean.replace(/^editorial_assets\//i, '');
  if (fallbackFolder && !clean.includes('/')) {
    clean = `${fallbackFolder}/${clean}`;
  }
  return `${HF_STUDIO_ASSETS_BASE}/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

export async function fetchStudioAssetsManifest(): Promise<StudioAssetsManifest> {
  if (cachedManifestPromise) return cachedManifestPromise;

  cachedManifestPromise = (async () => {
    try {
      const resp = await fetch(HF_STUDIO_MANIFEST_URL, { mode: 'cors', credentials: 'omit' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const raw = (await resp.json()) as Record<string, unknown>;

      const rawOverlays = Array.isArray(raw.overlays) ? raw.overlays : [];
      const overlays: ManifestOverlayAsset[] = [];
      for (let idx = 0; idx < rawOverlays.length; idx++) {
        const item = rawOverlays[idx];
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const file = String(r.file || r.path || r.url || '').trim();
        if (!file) continue;
        const id = String(r.id || `overlay_${idx + 1}`).trim();
        const label = String(r.label || r.name || id).trim();
        overlays.push({
          id,
          label,
          file,
          url: resolveHfAssetUrl(file, 'overlays'),
          blend: typeof r.blend === 'string' ? r.blend : 'screen',
          category: typeof r.category === 'string' ? r.category : 'glass',
        });
      }

      const rawFrames = Array.isArray(raw.frames) ? raw.frames : [];
      const remoteFrames: ManifestFrameAsset[] = [];
      for (let idx = 0; idx < rawFrames.length; idx++) {
        const item = rawFrames[idx];
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const file = String(r.file || r.path || r.url || '').trim();
        const id = String(r.id || `frame_img_${idx + 1}`).trim();
        const label = String(r.label || r.name || id).trim();
        remoteFrames.push({
          id,
          label,
          file: file || undefined,
          url: file ? resolveHfAssetUrl(file, 'frames') : undefined,
          category: typeof r.category === 'string' ? r.category : 'curated',
          isProcedural: !file,
        });
      }

      const rawFonts = Array.isArray(raw.fonts) ? raw.fonts : [];
      const fonts: ManifestFontAsset[] = [];
      for (let idx = 0; idx < rawFonts.length; idx++) {
        const item = rawFonts[idx];
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const file = String(r.file || r.path || r.url || '').trim();
        if (!file) continue;
        const name = String(r.name || r.label || r.family || `Font ${idx + 1}`).trim();
        const family = String(r.family || name).trim();
        const scriptRaw = String(r.script || 'latin').toLowerCase();
        const script: ManifestFontAsset['script'] =
          scriptRaw.includes('arab') ? 'arabic' : scriptRaw === 'both' ? 'both' : 'latin';
        fonts.push({
          id: String(r.id || `font_${idx + 1}`),
          name,
          family,
          script,
          url: resolveHfAssetUrl(file, 'fonts'),
        });
      }

      const mergedFrames: ManifestFrameAsset[] = [
        ...PROCEDURAL_COVER_FRAMES,
        ...remoteFrames.filter((rf) => !PROCEDURAL_COVER_FRAMES.some((pf) => pf.id === rf.id)),
      ];

      return { overlays, frames: mergedFrames, fonts };
    } catch {
      return {
        overlays: [],
        frames: [...PROCEDURAL_COVER_FRAMES],
        fonts: [],
      };
    }
  })();

  return cachedManifestPromise;
}

export function loadCorsImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const existing = imageLoadCache.get(url);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageLoadCache.set(url, p);
  return p;
}

export async function loadCoverMediaFromFile(file: File): Promise<{
  url: string;
  type: 'image' | 'video' | 'gif';
  element: HTMLImageElement | HTMLVideoElement;
}> {
  const url = URL.createObjectURL(file);
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  const isVideo = mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(name);
  const isGif = mime === 'image/gif' || name.endsWith('.gif');

  if (isVideo) {
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('تعذّر تحميل فيديو الغلاف المحلي.'));
    });
    return { url, type: 'video', element: video };
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('تعذّر تحميل صورة الغلاف المحلية.'));
    img.src = url;
  });
  return { url, type: isGif ? 'gif' : 'image', element: img };
}

export async function loadCustomFontFromUrl(family: string, url: string): Promise<boolean> {
  if (!family || !url || typeof FontFace === 'undefined') return false;
  if (loadedFontFamilies.has(family)) return true;
  try {
    const face = new FontFace(family, `url("${url}")`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    loadedFontFamilies.add(family);
    return true;
  } catch {
    return false;
  }
}

export async function loadCustomFontFromFile(file: File): Promise<string> {
  const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9\u0600-\u06FF _-]/g, '').trim() || 'CustomFont';
  const family = `NLCustom_${cleanName.slice(0, 28)}`;
  const buf = await file.arrayBuffer();
  const face = new FontFace(family, buf);
  const loaded = await face.load();
  document.fonts.add(loaded);
  loadedFontFamilies.add(family);
  return family;
}

const STYLE_MODE_FONT_SPECS: ReadonlyArray<{ family: string; file: string; weight: string }> = [
  { family: 'EdRoadRage', file: 'RoadRage-Regular.ttf', weight: '400' },
  { family: 'EdBebasNeue', file: 'BebasNeue-Regular.ttf', weight: '400' },
  { family: 'EdDawning', file: 'DawningofaNewDay.ttf', weight: '400' },
  { family: 'EdArefRuqaa', file: 'ArefRuqaa-Regular.ttf', weight: '400' },
  { family: 'EdReenieBeanie', file: 'ReenieBeanie-Regular.ttf', weight: '400' },
  { family: 'EdWaitingSunrise', file: 'WaitingfortheSunrise.ttf', weight: '400' },
  { family: 'EdQuicksandBold', file: 'Quicksand-Bold.ttf', weight: '700' },
  { family: 'EdComicBold', file: 'ComicNeue-Bold.ttf', weight: '700' },
  { family: 'EdNotoSerifBold', file: 'NotoSerif-Bold.ttf', weight: '700' },
  { family: 'EdCondensedBold', file: 'NotoSans-CondensedBold.ttf', weight: '700' },
  { family: 'EdWideHeavy', file: 'NotoSansDisplay-ExtraBold.ttf', weight: '800' },
  { family: 'EdArabicHeavy', file: 'NotoSansArabic-ExtraBold.ttf', weight: '800' },
  { family: 'EdArabicCondBold', file: 'NotoSansArabic-CondensedBold.ttf', weight: '700' },
  { family: 'EdUltraCondBlack', file: 'NotoSansDisplay-ExtraCondensedBlack.ttf', weight: '900' },
  { family: 'EdTechMono', file: 'Hack-Bold.ttf', weight: '700' },
  { family: 'EdGeoMonoline', file: 'Quicksand-Medium.ttf', weight: '500' },
  { family: 'EdArtDecoGeo', file: 'Quicksand-Light.ttf', weight: '300' },
];

let styleFontsPromise: Promise<void> | null = null;

export function ensureEditorialStyleFontsLoaded(): Promise<void> {
  if (styleFontsPromise) return styleFontsPromise;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    styleFontsPromise = Promise.resolve();
    return styleFontsPromise;
  }

  styleFontsPromise = Promise.all(
    STYLE_MODE_FONT_SPECS.map(async (spec) => {
      if (loadedFontFamilies.has(spec.family)) return;
      try {
        const url = `${HF_STUDIO_ASSETS_BASE}/fonts/${encodeURIComponent(spec.file)}`;
        const face = new FontFace(spec.family, `url("${url}")`, {
          weight: spec.weight,
          style: 'normal',
        });
        const loaded = await face.load();
        document.fonts.add(loaded);
        loadedFontFamilies.add(spec.family);
      } catch {
        // Fallback system/Google fonts will be used seamlessly if remote font fails
      }
    })
  ).then(() => undefined);

  return styleFontsPromise;
}

