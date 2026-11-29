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
  isAiPortraitVerified,
  pickUniqueMuseumFallback,
  releasePoetPortraitClaim,
} from '../services/poetryApiClient';
import {
  getPoetPortraitOverride,
  loadPoetPortraitOverrides,
  subscribePoetPortraitOverrides,
} from '../services/poetPortraitOverridesService';
import type { PoetPortraitSource, WikiPoetInfo } from '../types/poetry.types';

export interface UsePoetPortraitOptions {
  poetId?: string;
  poetName?: string;
  eraName?: string;
  initialWiki?: WikiPoetInfo | null;
  enabled: boolean;
  /** Viewport dwell delay (ms) before triggering AI portrait generation. */
  dwellMs?: number;
}

export interface UsePoetPortraitResult {
  wiki: WikiPoetInfo | null;
  portraitUrl: string | null;
  portraitSource: PoetPortraitSource;
  isGenerating: boolean;
  hasAdminOverride: boolean;
  adminOverrideUrl: string | null;
  applyForcedPortrait: (url: string, source: PoetPortraitSource) => void;
  clearForcedPortrait: () => void;
}

export function usePoetPortrait({
  poetId,
  poetName,
  eraName,
  initialWiki = null,
  enabled,
  dwellMs = 0,
}: UsePoetPortraitOptions): UsePoetPortraitResult {
  const poetKey = (poetId || poetName || '').trim();

  const [wiki, setWiki] = useState<WikiPoetInfo | null>(initialWiki);
  const [overrideTick, setOverrideTick] = useState(0);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [resolvedSource, setResolvedSource] = useState<PoetPortraitSource>('medallion');
  const [isGenerating, setIsGenerating] = useState(false);
  const [forcedPortrait, setForcedPortrait] = useState<{
    key: string;
    url: string;
    source: PoetPortraitSource;
  } | null>(null);

  useEffect(() => {
    setWiki(initialWiki);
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
    }
    setForcedPortrait(null);
  }, [poetKey]);

  // Clear local forced override when switching poets
  useEffect(() => {
    if (forcedPortrait && forcedPortrait.key !== poetKey) {
      setForcedPortrait(null);
    }
  }, [forcedPortrait, poetKey]);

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
    }).then((info) => {
      if (active) setWiki(info);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, poetId, poetName, eraName, wiki]);

  // 5-Tier Portrait Resolution Engine
  useEffect(() => {
    if (!enabled || !poetKey) return undefined;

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

    // Wait for wiki lookup before descending tiers 2..5
    if (!wiki) {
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
        setResolvedUrl(uniqueReal);
        setResolvedSource(src);
        setIsGenerating(false);
        return undefined;
      }
    }

    const controller = new AbortController();
    let active = true;
    let dwellTimer: ReturnType<typeof setTimeout> | null = null;

    const resolveFallbackTiers = async () => {
      // Tier 3: On-Demand AI Historical Portrait (concurrency-limited max 2)
      const aiUrl = wiki.aiPortraitUrl;
      if (aiUrl) {
        const alreadyVerified = isAiPortraitVerified(aiUrl);
        if (!alreadyVerified && active) {
          setIsGenerating(true);
        }
        const loadedAiUrl = await enqueueAiPortraitLoad(aiUrl, controller.signal);
        if (!active || controller.signal.aborted) return;
        setIsGenerating(false);

        if (loadedAiUrl) {
          const claimedAi = claimUniquePoetPortrait(poetKey, loadedAiUrl);
          if (claimedAi) {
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

    const needsDwell =
      dwellMs > 0 && Boolean(wiki.aiPortraitUrl) && !isAiPortraitVerified(wiki.aiPortraitUrl);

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
  }, [enabled, poetKey, wiki, dwellMs, overrideTick, forcedPortrait]);

  return {
    wiki,
    portraitUrl: resolvedUrl,
    portraitSource: resolvedSource,
    isGenerating,
    hasAdminOverride,
    adminOverrideUrl,
    applyForcedPortrait,
    clearForcedPortrait,
  };
}
