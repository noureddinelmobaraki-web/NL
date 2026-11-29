import type { ArtMuseumPiece } from '../types/art.types';

const OPENVERSE_MUSEUM_SOURCES =
  'clevelandmuseum,met,smithsonian,rijksmuseum,brooklynmuseum,europeana';

const SYNTHETIC_TITLE_PATTERNS = [
  /Fine Art Photography Plate\s*#/i,
  /Character Concept Illustration\s*#/i,
  /Fantasy Concept Artwork\s*#/i,
];

const BARE_UNTITLED_PATTERN = /^(untitled|no\s*title|sans\s*titre)$/i;

const GENERIC_ARTIST_PATTERN =
  /^(unknown|anonymous|classical master|classical artist|openverse global archive|wikimedia commons|smithsonian institution|v&a collection artist|library of congress division|the met archival collection|museum artist)$/i;

/**
 * Shared timeout-bounded JSON fetch so a single slow external museum API
 * never stalls an entire gallery batch.
 */
async function fetchJsonWithTimeout<T = any>(
  url: string,
  timeoutMs = 4500,
): Promise<T | null> {
  const hasNativeTimeout =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';

  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const signal = hasNativeTimeout
    ? AbortSignal.timeout(timeoutMs)
    : (() => {
        controller = new AbortController();
        timer = setTimeout(() => controller?.abort(), timeoutMs);
        return controller.signal;
      })();

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Wraps unresized external museum originals in a fast 400px WebP CDN proxy (wsrv.nl)
 * so grid cards load lightweight thumbnails instead of multi-megabyte raw plates,
 * while preserving raw imageUrl for instant onError fallback and highResUrl for Lightbox.
 */
export function toFastWebpThumb(rawUrl: string, width = 400): string {
  if (!rawUrl || rawUrl.includes('wsrv.nl')) {
    return rawUrl;
  }
  return `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&w=${width}&q=72&output=webp`;
}

/**
 * Strict museum-quality artwork filter rejecting missing URLs, blank titles,
 * synthetic placeholder captions, and bare "Untitled" records without a named artist.
 */
export function isValidArtPiece(piece: ArtMuseumPiece | null | undefined): boolean {
  if (!piece) return false;

  const thumb = (piece.thumbnailUrl || '').trim();
  const img = (piece.imageUrl || '').trim();
  if (!thumb && !img) return false;
  if (!img) return false;

  const title = (piece.title || '').trim();
  if (!title) return false;

  if (SYNTHETIC_TITLE_PATTERNS.some((re) => re.test(title))) {
    return false;
  }

  if (BARE_UNTITLED_PATTERN.test(title)) {
    const artist = (piece.artist || '').trim();
    if (!artist || GENERIC_ARTIST_PATTERN.test(artist)) {
      return false;
    }
  }

  return true;
}

/**
 * 1. Art Institute of Chicago API (Native IIIF Public Domain)
 */
export async function fetchChicagoArtworks(
  query = 'impressionism painting',
  limit = 6,
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const fields =
    'id,title,artist_title,date_display,medium_display,image_id,dimensions';
  const url = `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(query)}&query[term][is_public_domain]=true&limit=${limit}&page=${page}&fields=${fields}`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  const iiifBase = json?.config?.iiif_url || 'https://www.artic.edu/iiif/2';

  return (json?.data || [])
    .filter((item: any) => Boolean(item?.image_id))
    .map(
      (item: any): ArtMuseumPiece => ({
        id: `chicago-${item.id}`,
        source: 'chicago',
        sourceLabel: 'Art Institute of Chicago (AIC)',
        title: String(item.title || '').trim(),
        artist: String(item.artist_title || 'Classical Master').trim(),
        dateDisplay: item.date_display || '',
        mediumDisplay: item.medium_display || 'Oil on canvas',
        thumbnailUrl: `${iiifBase}/${item.image_id}/full/400,/0/default.jpg`,
        imageUrl: `${iiifBase}/${item.image_id}/full/843,/0/default.jpg`,
        highResUrl: `${iiifBase}/${item.image_id}/full/1686,/0/default.jpg`,
        dimensions: item.dimensions || undefined,
        externalUrl: `https://www.artic.edu/artworks/${item.id}`,
      }),
    )
    .filter(isValidArtPiece);
}

/**
 * 2. Cleveland Museum of Art Open Access API
 */
export async function fetchClevelandArtworks(
  query = 'painting',
  limit = 6,
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const skip = Math.max(0, (page - 1) * limit);
  const url = `https://openaccess-api.clevelandart.org/api/artworks/?q=${encodeURIComponent(query)}&has_image=1&cc0=1&limit=${limit}&skip=${skip}`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  return (json?.data || [])
    .filter((item: any) => Boolean(item?.images?.web?.url))
    .map(
      (item: any): ArtMuseumPiece => ({
        id: `cleveland-${item.id}`,
        source: 'cleveland',
        sourceLabel: 'Cleveland Museum of Art (CMA)',
        title: String(item.title || '').trim(),
        artist: String(
          item.creators?.[0]?.description ||
            item.culture?.[0] ||
            'Classical Artist',
        ).trim(),
        dateDisplay: item.creation_date || '',
        mediumDisplay: item.technique || item.type || 'Fine Art',
        thumbnailUrl: toFastWebpThumb(item.images.web.url, 400),
        imageUrl: item.images.web.url,
        highResUrl: item.images?.print?.url || item.images.web.url,
        dimensions: item.measurements || undefined,
        externalUrl:
          item.url || `https://www.clevelandart.org/art/${item.id}`,
      }),
    )
    .filter(isValidArtPiece);
}

/**
 * 3. Metropolitan Museum of Art (The Met) API — native web-large thumbnails
 */
export async function fetchMetMuseumArtworks(
  query = 'Van Gogh Monet',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&isPublicDomain=true&q=${encodeURIComponent(query)}`;
  const searchJson = await fetchJsonWithTimeout(searchUrl);
  if (!searchJson) return [];

  const pageSize = 6;
  const startIdx = Math.max(0, (page - 1) * pageSize);
  const ids: number[] = (searchJson?.objectIDs || []).slice(
    startIdx,
    startIdx + pageSize,
  );
  if (ids.length === 0) return [];

  const settled = await Promise.allSettled(
    ids.map((id) =>
      fetchJsonWithTimeout(
        `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`,
        3800,
      ),
    ),
  );

  return settled
    .map((entry) => (entry.status === 'fulfilled' ? entry.value : null))
    .filter((d): d is any =>
      Boolean(d && (d.primaryImageSmall || d.primaryImage)),
    )
    .map(
      (d): ArtMuseumPiece => {
        const directThumb = d.primaryImageSmall || d.primaryImage;
        return {
          id: `met-${d.objectID}`,
          source: 'met',
          sourceLabel: 'The Metropolitan Museum of Art (The Met)',
          title: String(d.title || '').trim(),
          artist: String(
            d.artistDisplayName || d.culture || 'Classical Master',
          ).trim(),
          dateDisplay: d.objectDate || '',
          mediumDisplay: d.medium || d.classification || 'Museum Piece',
          thumbnailUrl: directThumb,
          imageUrl: directThumb,
          highResUrl: d.primaryImage || directThumb,
          dimensions: d.dimensions || undefined,
          externalUrl: d.objectURL || undefined,
        };
      },
    )
    .filter(isValidArtPiece);
}

/**
 * 4. Victoria and Albert Museum (V&A London) API v2 — native IIIF
 */
export async function fetchVamMuseumArtworks(
  query = 'painting',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const json = await fetchJsonWithTimeout(
    `https://api.vam.ac.uk/v2/objects/search?q=${encodeURIComponent(query)}&images_exist=1&page_size=6&page=${page}`,
  );
  if (!json) return [];

  const records: any[] = json?.records ?? [];
  return records
    .filter((r) => Boolean(r?._primaryImageId))
    .map((r): ArtMuseumPiece => {
      const imgId = r._primaryImageId;
      return {
        id: `vam-${r.systemNumber}`,
        source: 'vam',
        sourceLabel: 'Victoria and Albert Museum (V&A)',
        title: String(r._primaryTitle || r.objectType || '').trim(),
        artist: String(r._primaryMaker?.name || 'V&A Collection Artist').trim(),
        dateDisplay: r._primaryDate || 'V&A Heritage',
        mediumDisplay: r.objectType || 'Fine Art & Design',
        thumbnailUrl: `https://framemark.vam.ac.uk/collections/${imgId}/full/!400,400/0/default.jpg`,
        imageUrl: `https://framemark.vam.ac.uk/collections/${imgId}/full/!800,800/0/default.jpg`,
        highResUrl: `https://framemark.vam.ac.uk/collections/${imgId}/full/!1686,1686/0/default.jpg`,
        externalUrl: `https://collections.vam.ac.uk/item/${r.systemNumber}`,
      };
    })
    .filter(isValidArtPiece);
}

/**
 * 5. Internet Archive Metropolitan Museum of Art Gallery (`collection:metropolitanmuseumofart-gallery`)
 */
export async function fetchArchiveMetGalleryArtworks(
  query = '',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const base =
    'collection:(metropolitanmuseumofart-gallery) AND mediatype:(image)';
  const qExpr = query.trim() ? `(${base}) AND (${query.trim()})` : base;
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qExpr)}&fl[]=identifier,title,creator,date,year,description&sort[]=downloads+desc&rows=6&page=${page}&output=json`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  const docs: any[] = Array.isArray(json?.response?.docs)
    ? json.response.docs
    : [];
  return docs
    .filter((d) => Boolean(d?.identifier))
    .map((d): ArtMuseumPiece => {
      const id = String(d.identifier);
      const artist = Array.isArray(d.creator) ? d.creator[0] : d.creator;
      const rawThumb = `https://archive.org/services/img/${encodeURIComponent(id)}`;
      return {
        id: `ia-met-${id}`,
        source: 'ia-met',
        sourceLabel: 'Internet Archive Met Gallery',
        title: String(d.title || '').trim(),
        artist: String(artist || 'The Met Archival Collection').trim(),
        dateDisplay: String(d.year || d.date || 'Classical Era'),
        mediumDisplay: 'Archival Museum Plate (CC0)',
        thumbnailUrl: toFastWebpThumb(rawThumb, 400),
        imageUrl: rawThumb,
        highResUrl: `https://iiif.archive.org/iiif/${encodeURIComponent(id)}/full/1686,/0/default.jpg`,
        externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
      };
    })
    .filter(isValidArtPiece);
}

/**
 * 6. Library of Congress Prints & Photographs Free-to-Use API — native thumb directly
 */
export async function fetchLocPrintsAndPhotographs(
  query = 'fine art print architecture',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const url = `https://www.loc.gov/pictures/search/?q=${encodeURIComponent(query)}&fo=json&c=6&sp=${page}`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  const results: any[] = Array.isArray(json?.results) ? json.results : [];
  return results
    .filter((r) => Boolean(r?.image?.full || r?.image?.thumb))
    .map((r, idx): ArtMuseumPiece => {
      const nativeThumb = r.image?.thumb
        ? String(r.image.thumb).replace(/^\/\//, 'https://')
        : '';
      const full = String(r.image?.full || nativeThumb).replace(
        /^\/\//,
        'https://',
      );
      return {
        id: `loc-print-${page}-${idx}-${r.pk || idx}`,
        source: 'loc',
        sourceLabel: 'Library of Congress Prints & Photographs',
        title: String(r.title || '').trim(),
        artist: String(r.creator || 'Library of Congress Division').trim(),
        dateDisplay: String(r.created_published_date || 'Archival Print'),
        mediumDisplay: 'Library of Congress Public Domain Print',
        thumbnailUrl: nativeThumb || toFastWebpThumb(full, 400),
        imageUrl: full,
        highResUrl: full,
        externalUrl: String(r.links?.item || 'https://www.loc.gov/pictures/'),
      };
    })
    .filter(isValidArtPiece);
}

/**
 * 7. Smithsonian & National Gallery of Art CC0 via Openverse (Museum-only sources)
 */
export async function fetchSmithsonianNgaOpenverse(
  query = 'painting portrait landscape',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&license=cc0&source=${OPENVERSE_MUSEUM_SOURCES}&page_size=6&page=${page}`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  const results: any[] = json?.results ?? [];
  return results
    .filter((r) => Boolean(r?.url))
    .map(
      (r): ArtMuseumPiece => ({
        id: `smithsonian-${r.id}`,
        source: 'smithsonian',
        sourceLabel: 'Smithsonian & National Gallery (CC0)',
        title: String(r.title || '').trim(),
        artist: String(r.creator || r.source || 'Smithsonian Institution').trim(),
        dateDisplay: 'Open Access CC0',
        mediumDisplay: `CC0 Museum Collection (${r.source || 'Smithsonian'})`,
        dimensions:
          r.width && r.height ? `${r.width} × ${r.height} px` : undefined,
        thumbnailUrl: toFastWebpThumb(r.thumbnail || r.url, 400),
        imageUrl: r.thumbnail || r.url,
        highResUrl: r.url,
        externalUrl: r.foreign_landing_url || r.url,
      }),
    )
    .filter(isValidArtPiece);
}

/**
 * 8. Wikimedia Commons Featured Art & Photography MediaWiki API — native 400px thumburl
 */
export async function fetchWikimediaCommonsArtworks(
  query = 'Featured pictures of paintings',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const limit = 6;
  const offset = Math.max(0, (page - 1) * limit);
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=filetype:bitmap+${encodeURIComponent(query)}&gsrlimit=${limit}&gsroffset=${offset}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=400&format=json&origin=*`;
  const json = await fetchJsonWithTimeout(url);
  if (!json) return [];

  const pages = Object.values(json?.query?.pages ?? {}) as any[];
  return pages
    .filter((p) => Boolean(p?.imageinfo?.[0]?.thumburl))
    .map((p): ArtMuseumPiece => {
      const info = p.imageinfo[0];
      const meta = info.extmetadata || {};
      const cleanTitle = (
        meta.ObjectName?.value ||
        p.title?.replace(/^File:/i, '').replace(/\.[a-z]+$/i, '') ||
        ''
      )
        .replace(/<[^>]+>/g, '')
        .trim()
        .slice(0, 90);
      const artist = (meta.Artist?.value || 'Wikimedia Commons')
        .replace(/<[^>]+>/g, '')
        .trim()
        .slice(0, 60);
      const dateStr = (meta.DateTimeOriginal?.value || 'Archival')
        .replace(/<[^>]+>/g, '')
        .trim()
        .slice(0, 30);
      return {
        id: `wiki-${p.pageid}`,
        source: 'wikimedia',
        sourceLabel: 'Wikimedia Commons Featured',
        title: cleanTitle,
        artist,
        dateDisplay: dateStr,
        mediumDisplay: 'Wikimedia Commons High-Res Plate',
        thumbnailUrl: info.thumburl,
        imageUrl: info.thumburl,
        highResUrl: info.url || info.thumburl,
        externalUrl:
          info.descriptionurl ||
          `https://commons.wikimedia.org/?curid=${p.pageid}`,
      };
    })
    .filter(isValidArtPiece);
}

/**
 * 9. Openverse Global Commons (Strictly restricted to museum & heritage institutions)
 */
export async function fetchOpenverseArtworks(
  query = 'fine art oil painting',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const json = await fetchJsonWithTimeout(
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&license_type=commercial,modification&source=${OPENVERSE_MUSEUM_SOURCES}&page_size=6&page=${page}`,
  );
  if (!json) return [];

  const results: any[] = json?.results ?? [];
  return results
    .filter((r) => Boolean(r?.url))
    .map(
      (r): ArtMuseumPiece => ({
        id: `openverse-${r.id}`,
        source: 'openverse',
        sourceLabel: 'Openverse Global Commons',
        title: String(r.title || '').trim(),
        artist: String(r.creator || r.source || 'Openverse Global Archive').trim(),
        dateDisplay: 'Public Domain / CC',
        mediumDisplay: `Openverse (${r.source || 'Museum'})`,
        dimensions:
          r.width && r.height ? `${r.width} × ${r.height} px` : undefined,
        thumbnailUrl: toFastWebpThumb(r.thumbnail || r.url, 400),
        imageUrl: r.thumbnail || r.url,
        highResUrl: r.url,
        externalUrl: r.foreign_landing_url || r.url,
      }),
    )
    .filter(isValidArtPiece);
}

function extractMicrIoId(node: unknown): string | null {
  if (!node) return null;
  if (typeof node === 'string') {
    const match = node.match(/https?:\/\/iiif\.micr\.io\/([A-Za-z0-9_-]+)/i);
    return match ? match[1] : null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = extractMicrIoId(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object') {
    for (const value of Object.values(node as Record<string, unknown>)) {
      const found = extractMicrIoId(value);
      if (found) return found;
    }
  }
  return null;
}

function extractLinkedArtLabel(node: any): string {
  if (!node) return '';
  if (typeof node._label === 'string' && node._label.trim()) return node._label.trim();
  const ids = Array.isArray(node.identified_by) ? node.identified_by : [];
  for (const entry of ids) {
    if (entry?.type === 'Name' && typeof entry.content === 'string' && entry.content.trim()) {
      return entry.content.trim();
    }
  }
  for (const entry of ids) {
    if (typeof entry?.content === 'string' && entry.content.trim()) {
      return entry.content.trim();
    }
  }
  return '';
}

/**
 * 10. Rijksmuseum Linked Art Search API (Keyless 2026) + IIIF 3.0 (`iiif.micr.io`)
 */
export async function fetchRijksmuseumArtworks(
  query = '',
  limit = 6,
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const trimmed = query.trim();
  const params = new URLSearchParams({ imageAvailable: 'true' });
  if (trimmed) {
    params.set('description', trimmed);
  } else {
    params.set('type', 'painting');
  }

  let searchJson = await fetchJsonWithTimeout(
    `https://data.rijksmuseum.nl/search/collection?${params.toString()}`,
    4500,
  );
  if ((!searchJson || !Array.isArray(searchJson.orderedItems) || searchJson.orderedItems.length === 0) && trimmed) {
    const fallbackParams = new URLSearchParams({
      imageAvailable: 'true',
      title: trimmed,
    });
    searchJson = await fetchJsonWithTimeout(
      `https://data.rijksmuseum.nl/search/collection?${fallbackParams.toString()}`,
      4500,
    );
  }

  const orderedItems: Array<{ id?: string }> = Array.isArray(searchJson?.orderedItems)
    ? searchJson.orderedItems
    : [];
  if (orderedItems.length === 0) return [];

  const startIdx = Math.max(0, (page - 1) * limit);
  const slice = orderedItems
    .slice(startIdx, startIdx + limit)
    .map((entry) => String(entry?.id || '').trim())
    .filter((id) => id.startsWith('https://'));

  if (slice.length === 0) return [];

  const settled = await Promise.allSettled(
    slice.map(async (objectUri): Promise<ArtMuseumPiece | null> => {
      const obj = await fetchJsonWithTimeout<any>(objectUri, 3800);
      if (!obj) return null;

      let micrId = extractMicrIoId(obj);

      // Linked Art stores the digital IIIF visual item under shows / representation
      if (!micrId) {
        const visualUri =
          obj?.shows?.[0]?.id ||
          obj?.representation?.[0]?.id ||
          obj?.subject_of?.[0]?.id ||
          '';
        if (typeof visualUri === 'string' && visualUri.startsWith('https://')) {
          const visualDoc = await fetchJsonWithTimeout<any>(visualUri, 3200);
          micrId = extractMicrIoId(visualDoc);
          if (!micrId) {
            const digitalUri =
              visualDoc?.digitally_shown_by?.[0]?.id ||
              visualDoc?.representation?.[0]?.id ||
              '';
            if (typeof digitalUri === 'string' && digitalUri.startsWith('https://')) {
              const digitalDoc = await fetchJsonWithTimeout<any>(digitalUri, 3000);
              micrId = extractMicrIoId(digitalDoc);
            }
          }
        }
      }

      if (!micrId) return null;

      const title = extractLinkedArtLabel(obj);
      const artistNode =
        obj?.produced_by?.part?.[0]?.carried_out_by?.[0] ||
        obj?.produced_by?.carried_out_by?.[0];
      const artist =
        (typeof artistNode?._label === 'string' && artistNode._label.trim()) ||
        'Rijksmuseum Master';
      const dateDisplay =
        obj?.produced_by?.timespan?.identified_by?.[0]?.content ||
        obj?.produced_by?.timespan?._label ||
        'Dutch Golden Age';
      const objectNum =
        (Array.isArray(obj?.identified_by)
          ? obj.identified_by.find(
              (x: any) =>
                x?.type === 'Identifier' && typeof x?.content === 'string',
            )?.content
          : '') || '';
      const shortId = objectUri.split('/').filter(Boolean).pop() || micrId;

      return {
        id: `rijks-${shortId}`,
        source: 'rijksmuseum',
        sourceLabel: 'Rijksmuseum (Amsterdam)',
        title,
        artist,
        dateDisplay: String(dateDisplay),
        mediumDisplay: 'Rijksmuseum Open Collection (IIIF 3.0)',
        thumbnailUrl: `https://iiif.micr.io/${micrId}/full/400,/0/default.jpg`,
        imageUrl: `https://iiif.micr.io/${micrId}/full/843,/0/default.jpg`,
        highResUrl: `https://iiif.micr.io/${micrId}/full/1600,/0/default.jpg`,
        externalUrl: objectNum
          ? `https://www.rijksmuseum.nl/en/collection/${encodeURIComponent(objectNum)}`
          : objectUri,
      };
    }),
  );

  return settled
    .map((entry) => (entry.status === 'fulfilled' ? entry.value : null))
    .filter((piece): piece is ArtMuseumPiece => isValidArtPiece(piece));
}
