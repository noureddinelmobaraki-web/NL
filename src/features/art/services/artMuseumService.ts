import type { ArtMuseumPiece, MuseumSourceId } from '../types/art.types';
import {
  fetchChicagoArtworks,
  fetchClevelandArtworks,
  fetchMetMuseumArtworks,
  fetchArchiveMetGalleryArtworks,
  fetchVamMuseumArtworks,
  fetchRijksmuseumArtworks,
  fetchLocPrintsAndPhotographs,
  fetchSmithsonianNgaOpenverse,
  fetchWikimediaCommonsArtworks,
  fetchOpenverseArtworks,
  isValidArtPiece,
} from './museumApisClient';

const galleryCache = new Map<string, ArtMuseumPiece[]>();

function deduplicateArtworks(items: ArtMuseumPiece[]): ArtMuseumPiece[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!isValidArtPiece(item) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

async function settleBatches(
  tasks: Array<Promise<ArtMuseumPiece[]>>,
): Promise<ArtMuseumPiece[]> {
  const settled = await Promise.allSettled(tasks);
  const out: ArtMuseumPiece[] = [];
  for (const entry of settled) {
    if (entry.status === 'fulfilled' && Array.isArray(entry.value)) {
      out.push(...entry.value);
    }
  }
  return out;
}

/**
 * Fast Incremental Museum Loader:
 * - On initial load (`page === 1`), fetches 2 ultra-fast native IIIF sources (Chicago + V&A)
 *   so the initial grid renders in < 400ms.
 * - Uses Promise.allSettled across every bucket so a single timed-out museum never stalls a batch.
 * - On subsequent scroll pages (`page = 2, 3, 4...`), rotates through verified museum vaults only.
 */
export async function fetchUnifiedArtGallery(
  category: string,
  searchQuery = '',
  page = 1,
): Promise<ArtMuseumPiece[]> {
  const cacheKey = `${category}::${searchQuery.trim().toLowerCase()}::p${page}`;
  const cached = galleryCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  const q = searchQuery.trim();
  const apiRound = Math.max(1, Math.ceil(page / 4));
  const bucket = (page - 1) % 4; // 0 = fast initial pair, 1 = Cleveland+Wiki/LOC, 2 = Met+IA-Met, 3 = Smithsonian+Wiki+Openverse

  if (q.length > 0) {
    let batch: ArtMuseumPiece[] = [];
    if (bucket === 0) {
      batch = await settleBatches([
        fetchChicagoArtworks(q, 8, apiRound),
        fetchVamMuseumArtworks(q, apiRound),
      ]);
    } else if (bucket === 1) {
      batch = await settleBatches([
        fetchClevelandArtworks(q, 8, apiRound),
        fetchRijksmuseumArtworks(q, 6, apiRound),
        fetchLocPrintsAndPhotographs(q, apiRound),
      ]);
    } else if (bucket === 2) {
      batch = await settleBatches([
        fetchMetMuseumArtworks(q, apiRound),
        fetchArchiveMetGalleryArtworks(q, apiRound),
      ]);
    } else {
      batch = await settleBatches([
        fetchSmithsonianNgaOpenverse(q, apiRound),
        fetchWikimediaCommonsArtworks(q, apiRound),
        fetchOpenverseArtworks(q, apiRound),
      ]);
    }
    const combined = deduplicateArtworks(batch);
    if (combined.length > 0) {
      galleryCache.set(cacheKey, combined);
    }
    return combined;
  }

  let results: ArtMuseumPiece[] = [];

  switch (category) {
    case 'paintings': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('oil painting masterpiece impressionism', 8, apiRound),
          fetchVamMuseumArtworks('oil painting Turner Constable', apiRound),
        ]);
      } else if (bucket === 1) {
        results = await settleBatches([
          fetchClevelandArtworks('oil on canvas painting', 8, apiRound),
          fetchRijksmuseumArtworks('Rembrandt Vermeer landscape', 6, apiRound),
          fetchWikimediaCommonsArtworks('Featured pictures of paintings', apiRound),
        ]);
      } else if (bucket === 2) {
        results = await settleBatches([
          fetchMetMuseumArtworks('Van Gogh Monet Rembrandt Vermeer Cezanne', apiRound),
          fetchArchiveMetGalleryArtworks('painting', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchSmithsonianNgaOpenverse('oil painting masterpiece', apiRound),
          fetchOpenverseArtworks('fine art oil painting', apiRound),
        ]);
      }
      break;
    }

    case 'photography': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('photograph landscape portrait', 8, apiRound),
          fetchLocPrintsAndPhotographs('fine art photography landscape', apiRound),
        ]);
      } else if (bucket === 1) {
        results = await settleBatches([
          fetchClevelandArtworks('photograph', 8, apiRound),
          fetchLocPrintsAndPhotographs('historic photograph landscape', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchWikimediaCommonsArtworks('Featured pictures of landscapes photography', apiRound),
          fetchOpenverseArtworks('fine art photography landscape', apiRound),
        ]);
      }
      break;
    }

    case 'japanese': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('Hokusai Hiroshige ukiyo-e woodblock print', 8, apiRound),
          fetchVamMuseumArtworks('Japanese woodblock print ukiyo-e', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchClevelandArtworks('Japanese woodblock print Edo', 6, apiRound),
          fetchMetMuseumArtworks('Hokusai Hiroshige Utamaro Japanese print', apiRound),
          fetchWikimediaCommonsArtworks('Ukiyo-e Hokusai Hiroshige', apiRound),
        ]);
      }
      break;
    }

    case 'illustrations': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('watercolor illustration drawing poster', 8, apiRound),
          fetchVamMuseumArtworks('illustration poster design', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchLocPrintsAndPhotographs('vintage poster illustration', apiRound),
          fetchWikimediaCommonsArtworks('Featured pictures of illustrations drawings', apiRound),
          fetchChicagoArtworks('drawing print etching illustration', 8, apiRound),
        ]);
      }
      break;
    }

    case 'sculpture': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('marble bronze sculpture statue', 8, apiRound),
          fetchVamMuseumArtworks('marble sculpture statue', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchClevelandArtworks('sculpture marble bronze', 6, apiRound),
          fetchMetMuseumArtworks('Greek Roman Renaissance marble sculpture', apiRound),
          fetchArchiveMetGalleryArtworks('sculpture', apiRound),
          fetchWikimediaCommonsArtworks('Featured pictures of sculptures', apiRound),
        ]);
      }
      break;
    }

    case 'manuscripts': {
      if (bucket === 0) {
        results = await settleBatches([
          fetchChicagoArtworks('manuscript calligraphy miniature', 8, apiRound),
          fetchVamMuseumArtworks('illuminated manuscript calligraphy', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchClevelandArtworks('illuminated manuscript calligraphy', 6, apiRound),
          fetchMetMuseumArtworks('Islamic calligraphy illuminated manuscript', apiRound),
          fetchWikimediaCommonsArtworks('Illuminated manuscripts calligraphy', apiRound),
        ]);
      }
      break;
    }

    case 'all':
    default: {
      if (bucket === 0) {
        // Page 1: 2 ultra-fast native IIIF sources
        results = await settleBatches([
          fetchChicagoArtworks('impressionism masterpiece painting', 8, apiRound),
          fetchVamMuseumArtworks('painting renaissance baroque', apiRound),
        ]);
      } else if (bucket === 1) {
        results = await settleBatches([
          fetchClevelandArtworks('painting masterpiece', 8, apiRound),
          fetchRijksmuseumArtworks('', 6, apiRound),
          fetchWikimediaCommonsArtworks('Featured pictures of paintings', apiRound),
        ]);
      } else if (bucket === 2) {
        results = await settleBatches([
          fetchMetMuseumArtworks('Monet Van Gogh Vermeer', apiRound),
          fetchArchiveMetGalleryArtworks('', apiRound),
          fetchLocPrintsAndPhotographs('masterpiece fine art print', apiRound),
        ]);
      } else {
        results = await settleBatches([
          fetchSmithsonianNgaOpenverse('painting portrait landscape', apiRound),
          fetchWikimediaCommonsArtworks('Featured pictures of paintings', apiRound),
        ]);
      }
      break;
    }
  }

  const finalItems = deduplicateArtworks(results);
  if (finalItems.length === 0) {
    const fallbackItems = deduplicateArtworks(
      await fetchChicagoArtworks('masterpiece painting', 10, page),
    );
    if (fallbackItems.length > 0) {
      galleryCache.set(cacheKey, fallbackItems);
    }
    return fallbackItems;
  }
  galleryCache.set(cacheKey, finalItems);
  return finalItems;
}

export function getMuseumBadgeLabel(source: MuseumSourceId): string {
  switch (source) {
    case 'chicago':
      return 'Art Institute of Chicago (AIC)';
    case 'met':
      return 'The Metropolitan Museum of Art (The Met)';
    case 'ia-met':
      return 'Internet Archive Met Gallery';
    case 'cleveland':
      return 'Cleveland Museum of Art (CMA)';
    case 'vam':
      return 'Victoria and Albert Museum (V&A)';
    case 'rijksmuseum':
      return 'Rijksmuseum (Amsterdam)';
    case 'loc':
      return 'Library of Congress Prints & Photos';
    case 'smithsonian':
      return 'Smithsonian & National Gallery (CC0)';
    case 'wikimedia':
      return 'Wikimedia Commons Featured';
    case 'openverse':
      return 'Openverse Global Commons';
    default:
      return 'World Museum Archive';
  }
}
