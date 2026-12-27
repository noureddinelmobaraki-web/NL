/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * usePoetPortrait
 * - Shared 5-tier poet portrait resolver with strict global URL deduplication:
 *   1. Admin Override (Supabase `poet_portrait_overrides` session cache)
 *   2. Verified Real Portrait (Arabic/English/French Wikipedia, Wikidata P18, strict Commons)
 *   3. On-Demand AI Historical Portrait (concurrency-limited queue max 2, optional dwell debounce)
 *   4. Non-Repeating Open-Access Museum Islamic Art Pool (Cleveland + Art Institute of Chicago)
 *   5. Bespoke Era-Colored Calligraphy Medallion (`portraitUrl = null`)
 */

import { useCallback, useEffect, useState } from 'react';
import {
  claimUniquePoetPortrait,
  enqueueAiPortraitLoad,
  fetchPoetWikiInfo,
  fetchPoetryMuseumPool,
  getCachedPoetPortraitUrl,
  isAiPortraitVerified,
  markAiPortraitVerified,
  pickUniqueMuseumFallback,
  releasePoetPortraitClaim,
  removeCachedPoetPortraitUrl,
  setCachedPoetPortraitUrl,
} from '../services/poetryApiClient';
import {
  getPoetPortraitOverride,
  loadPoetPortraitOverrides,
  subscribePoetPortraitOverrides,
} from '../services/poetPortraitOverridesService';
import { normalizePoetKey } from '../services/arabicSearchNormalizer';
import { fetchPublicPortraitsManifest } from '../services/poetrySearchEngine';
import type { PoetPortraitSource, WikiPoetInfo } from '../types/poetry.types';

export interface UsePoetPortraitOptions {
  poetId?: string;
  poetName?: string;
  eraName?: string;
  wikiSlug?: string;
  portraitKey?: string | null;
  initialWiki?: WikiPoetInfo | null;
  enabled: boolean;
  /** Viewport dwell delay (ms) before triggering AI portrait generation. */
  dwellMs?: number;
}

export interface UsePoetPortraitResult {
  wiki: WikiPoetInfo | null;
  portraitUrl: string | null;
  portraitSource: PoetPortraitSource;
  portraitAttribution: string | null;
  isGenerating: boolean;
  hasAdminOverride: boolean;
  adminOverrideUrl: string | null;
  applyForcedPortrait: (url: string, source: PoetPortraitSource) => void;
  clearForcedPortrait: () => void;
}

function resolveInitialTier0Portrait(poetKey: string): {
  url: string | null;
  source: PoetPortraitSource;
} {
  if (!poetKey) return { url: null, source: 'medallion' };
  const adminUrl = getPoetPortraitOverride(poetKey);
  if (adminUrl) {
    const claimed = claimUniquePoetPortrait(poetKey, adminUrl);
    if (claimed) return { url: claimed, source: 'admin' };
  }
  const cached = getCachedPoetPortraitUrl(poetKey);
  if (cached) {
    const claimed = claimUniquePoetPortrait(poetKey, cached.url);
    if (claimed) return { url: claimed, source: cached.source };
  }
  return { url: null, source: 'medallion' };
}

export function usePoetPortrait({
  poetId,
  poetName,
  eraName,
  wikiSlug,
  portraitKey = null,
  initialWiki = null,
  enabled,
  dwellMs = 0,
}: UsePoetPortraitOptions): UsePoetPortraitResult {
  const poetKey = (poetId || poetName || '').trim();

  const [wiki, setWiki] = useState<WikiPoetInfo | null>(initialWiki);
  const [overrideTick, setOverrideTick] = useState(0);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    return resolveInitialTier0Portrait(poetKey).url;
  });
  const [resolvedSource, setResolvedSource] = useState<PoetPortraitSource>(() => {
    return resolveInitialTier0Portrait(poetKey).source;
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [hfPortrait, setHfPortrait] = useState<{
    key: string;
    url: string;
    attribution: string | null;
  } | null>(null);
  const [forcedPortrait, setForcedPortrait] = useState<{
    key: string;
    url: string;
    source: PoetPortraitSource;
  } | null>(null);

  useEffect(() => {
    setWiki(initialWiki);
    const tier0 = resolveInitialTier0Portrait(poetKey);
    if (tier0.url) {
      setResolvedUrl(tier0.url);
      setResolvedSource(tier0.source);
    }
  }, [poetKey, initialWiki]);

  // Subscribe to session-wide admin override updates (zero extra Supabase queries)
  useEffect(() => {
    void loadPoetPortraitOverrides();
    return subscribePoetPortraitOverrides(() => {
      setOverrideTick((n) => n + 1);
    });
  }, []);

  const adminOverrideUrl = poetKey ? getPoetPortraitOverride(poetKey) : null;
  const hasAdminOverride = Boolean(adminOverrideUrl);

  const applyForcedPortrait = useCallback(
    (url: string, source: PoetPortraitSource) => {
      if (!poetKey) return;
      releasePoetPortraitClaim(poetKey);
      claimUniquePoetPortrait(poetKey, url);
      setCachedPoetPortraitUrl(poetKey, url, source);
      if (source === 'ai') {
        markAiPortraitVerified(url);
      }
      setForcedPortrait({ key: poetKey, url, source });
      setResolvedUrl(url);
      setResolvedSource(source);
      setIsGenerating(false);
    },
    [poetKey],
  );

  const clearForcedPortrait = useCallback(() => {
    if (poetKey) {
      releasePoetPortraitClaim(poetKey);
      removeCachedPoetPortraitUrl(poetKey);
    }
    setForcedPortrait(null);
  }, [poetKey]);

  // Clear local forced override when switching poets
  useEffect(() => {
    if (forcedPortrait && forcedPortrait.key !== poetKey) {
      setForcedPortrait(null);
    }
  }, [forcedPortrait, poetKey]);

  // Tier 1.5: Resolve verified CC0 / Wikimedia portraits from public HF portraits-manifest.json (v3)
  useEffect(() => {
    if (!enabled || !poetKey) return undefined;
    const controller = new AbortController();
    let active = true;

    void fetchPublicPortraitsManifest(controller.signal).then((manifest) => {
      if (!active || !manifest?.items || !manifest.baseUrl) return;
      const candidates: string[] = [];
      if (portraitKey) candidates.push(portraitKey.trim());
      if (poetId) candidates.push(poetId.trim());
      const normName = poetName ? normalizePoetKey(poetName) : '';
      if (normName) {
        const aliased = manifest.aliases?.[normName];
        if (aliased) candidates.push(aliased);
        candidates.push(normName);
      }
      if (poetName && manifest.aliases?.[poetName.trim()]) {
        candidates.push(manifest.aliases[poetName.trim()]);
      }

      for (const key of candidates) {
        const entry = manifest.items[key];
        if (entry?.p) {
          const base = manifest.baseUrl.replace(/\/+$/, '');
          const rel = entry.p.replace(/^\/+/, '');
          setHfPortrait({
            key: poetKey,
            url: `${base}/${rel}`,
            attribution: entry.attribution || entry.license || null,
          });
          return;
        }
      }
      setHfPortrait((prev) => (prev?.key === poetKey ? null : prev));
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, poetKey, poetId, poetName, portraitKey]);

  // Fetch Wikipedia / Wikidata / Strict Commons metadata
  useEffect(() => {
    if (!enabled || !poetName) return undefined;
    const hasMeta =
      wiki &&
      (wiki.thumbnail !== null ||
        wiki.aiPortraitUrl !== undefined ||
        wiki.extract !== null ||
        wiki.pageUrl !== null);
    if (hasMeta) return undefined;

    const controller = new AbortController();
    let active = true;

    void fetchPoetWikiInfo(poetName, controller.signal, {
      poetId: poetId || undefined,
      eraName: eraName || undefined,
      wikiSlug: wikiSlug || undefined,
    }).then((info) => {
      if (active) setWiki(info);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, poetId, poetName, eraName, wikiSlug, wiki]);

  // 5-Tier Portrait Resolution Engine (with Instant Tier 0 & R2 Queue Bypass)
  useEffect(() => {
    if (!poetKey) return undefined;

    // Tier 1: Admin Override always takes highest priority
    const currentAdminOverride = getPoetPortraitOverride(poetKey);
    if (currentAdminOverride) {
      releasePoetPortraitClaim(poetKey);
      claimUniquePoetPortrait(poetKey, currentAdminOverride);
      setResolvedUrl(currentAdminOverride);
      setResolvedSource('admin');
      setIsGenerating(false);
      return undefined;
    }

    // Respect locally regenerated AI portrait during current view session
    if (forcedPortrait && forcedPortrait.key === poetKey) {
      setResolvedUrl(forcedPortrait.url);
      setResolvedSource(forcedPortrait.source);
      setIsGenerating(false);
      return undefined;
    }

    // Tier 1.5: Verified Public HF Portraits Manifest v3 (zero R2 writes, zero Workers AI quota)
    if (hfPortrait && hfPortrait.key === poetKey) {
      const claimedHf = claimUniquePoetPortrait(poetKey, hfPortrait.url);
      if (claimedHf) {
        setCachedPoetPortraitUrl(poetKey, claimedHf, 'hf-public');
        setResolvedUrl(claimedHf);
        setResolvedSource('hf-public');
        setIsGenerating(false);
        return undefined;
      }
    }

    // Instant Tier 0: If cached in localStorage (`nl_poet_portrait_url_cache_v2`), display on frame 1
    // even before `enabled` or `wiki` finishes resolving!
    const cachedTier0 = getCachedPoetPortraitUrl(poetKey);
    if (cachedTier0 && !wiki) {
      const claimedTier0 = claimUniquePoetPortrait(poetKey, cachedTier0.url);
      if (claimedTier0) {
        setResolvedUrl(claimedTier0);
        setResolvedSource(cachedTier0.source);
      }
    }

    if (!enabled || !wiki) {
      return undefined;
    }

    // Tier 2: Verified Real Portrait (Arabic/EN/FR Wiki, Wikidata P18, strict Commons)
    if (wiki.thumbnail) {
      const uniqueReal = claimUniquePoetPortrait(poetKey, wiki.thumbnail);
      if (uniqueReal) {
        const src: PoetPortraitSource =
          wiki.portraitSource === 'wikidata' ||
          wiki.portraitSource === 'commons' ||
          wiki.portraitSource === 'wiki'
            ? wiki.portraitSource
            : 'wiki';
        setCachedPoetPortraitUrl(poetKey, uniqueReal, src);
        setResolvedUrl(uniqueReal);
        setResolvedSource(src);
        setIsGenerating(false);
        return undefined;
      }
    }

    const aiUrl = wiki.aiPortraitUrl;
    const isCachedInR2OrVerified =
      Boolean(aiUrl) &&
      (wiki.aiPortraitCached === true ||
        isAiPortraitVerified(aiUrl) ||
        (cachedTier0?.source === 'ai' && cachedTier0.url === aiUrl));

    // Fast-Path Bypass for Cached R2 Portraits: skip dwellMs AND skip enqueueAiPortraitLoad completely!
    if (aiUrl && isCachedInR2OrVerified) {
      markAiPortraitVerified(aiUrl);
      const claimedAi = claimUniquePoetPortrait(poetKey, aiUrl);
      if (claimedAi) {
        setCachedPoetPortraitUrl(poetKey, claimedAi, 'ai');
        setResolvedUrl(claimedAi);
        setResolvedSource('ai');
        setIsGenerating(false);
        return undefined;
      }
    }

    const controller = new AbortController();
    let active = true;
    let dwellTimer: ReturnType<typeof setTimeout> | null = null;

    const resolveFallbackTiers = async () => {
      // Tier 3: On-Demand AI Historical Portrait (concurrency-limited max 2 ONLY for uncached generation)
      if (aiUrl) {
        if (active) {
          setIsGenerating(true);
        }
        const loadedAiUrl = await enqueueAiPortraitLoad(aiUrl, controller.signal);
        if (!active || controller.signal.aborted) return;
        setIsGenerating(false);

        if (loadedAiUrl) {
          const claimedAi = claimUniquePoetPortrait(poetKey, loadedAiUrl);
          if (claimedAi) {
            setCachedPoetPortraitUrl(poetKey, claimedAi, 'ai');
            setResolvedUrl(claimedAi);
            setResolvedSource('ai');
            return;
          }
        }
      }

      // Tier 4: Non-Repeating Open-Access Museum Islamic Art Pool
      const pool = await fetchPoetryMuseumPool(controller.signal);
      if (!active || controller.signal.aborted) return;

      const museumUrl = pickUniqueMuseumFallback(poetKey, pool);
      if (museumUrl) {
        setResolvedUrl(museumUrl);
        setResolvedSource('museum');
        return;
      }

      // Tier 5: Bespoke Era-Colored Calligraphy Medallion
      setResolvedUrl(null);
      setResolvedSource('medallion');
    };

    // Reserve dwellMs strictly for brand-new uncached AI generation
    const needsDwell = dwellMs > 0 && Boolean(aiUrl) && !isCachedInR2OrVerified;

    if (needsDwell) {
      dwellTimer = setTimeout(() => {
        if (active && !controller.signal.aborted) {
          void resolveFallbackTiers();
        }
      }, dwellMs);
    } else {
      void resolveFallbackTiers();
    }

    return () => {
      active = false;
      if (dwellTimer !== null) clearTimeout(dwellTimer);
      controller.abort();
      setIsGenerating(false);
    };
  }, [enabled, poetKey, wiki, dwellMs, overrideTick, forcedPortrait, hfPortrait]);

  return {
    wiki,
    portraitUrl: resolvedUrl,
    portraitSource: resolvedSource,
    portraitAttribution:
      resolvedSource === 'hf-public' && hfPortrait?.key === poetKey
        ? hfPortrait.attribution
        : null,
    isGenerating,
    hasAdminOverride,
    adminOverrideUrl,
    applyForcedPortrait,
    clearForcedPortrait,
  };
}
