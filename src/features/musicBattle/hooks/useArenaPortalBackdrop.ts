import { useEffect, useMemo, useState } from 'react';
import type { BattleCompetitor, BattleCompetitorScope } from '../types/battleTypes';

export interface UseArenaPortalBackdropOptions {
  scope: BattleCompetitorScope;
  competitorA: BattleCompetitor | null;
  competitorB: BattleCompetitor | null;
  activeTrackCoverA?: string | null;
  activeTrackCoverB?: string | null;
  blindMode: boolean;
}

export interface ArenaPortalBackdropState {
  leftUrl: string | null;
  rightUrl: string | null;
  ready: boolean;
  isPortraitMode: boolean;
  backdropKey: string;
}

const PRELOAD_SAFETY_TIMEOUT_MS = 450;

function sanitizePortalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.startsWith('https://') ? trimmed : null;
}

function preloadImageWithTimeout(url: string | null, timeoutMs: number): Promise<boolean> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);

    img.onload = () => {
      if (img.naturalWidth === 0) {
        finish(false);
        return;
      }
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(img.naturalWidth > 0));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

export function useArenaPortalBackdrop({
  scope,
  competitorA,
  competitorB,
  activeTrackCoverA,
  activeTrackCoverB,
  blindMode,
}: UseArenaPortalBackdropOptions): ArenaPortalBackdropState {
  const isPortraitMode = scope !== 'artist';

  const resolved = useMemo(() => {
    if (blindMode || !competitorA || !competitorB) {
      return {
        leftUrl: null as string | null,
        rightUrl: null as string | null,
        backdropKey: 'blind',
      };
    }

    const leftUrl =
      scope === 'artist'
        ? sanitizePortalUrl(activeTrackCoverA) ?? sanitizePortalUrl(competitorA.coverUrl)
        : sanitizePortalUrl(competitorA.artistPortraitUrl);

    const rightUrl =
      scope === 'artist'
        ? sanitizePortalUrl(activeTrackCoverB) ?? sanitizePortalUrl(competitorB.coverUrl)
        : sanitizePortalUrl(competitorB.artistPortraitUrl);

    return {
      leftUrl,
      rightUrl,
      backdropKey: `${competitorA.id}|${competitorB.id}|${leftUrl ?? 'none'}|${rightUrl ?? 'none'}`,
    };
  }, [
    blindMode,
    scope,
    competitorA,
    competitorB,
    activeTrackCoverA,
    activeTrackCoverB,
  ]);

  const [readyKey, setReadyKey] = useState<string>('');

  useEffect(() => {
    if (!resolved.leftUrl && !resolved.rightUrl) {
      setReadyKey('');
      return;
    }

    let cancelled = false;
    const targetKey = resolved.backdropKey;

    void Promise.all([
      preloadImageWithTimeout(resolved.leftUrl, PRELOAD_SAFETY_TIMEOUT_MS),
      preloadImageWithTimeout(resolved.rightUrl, PRELOAD_SAFETY_TIMEOUT_MS),
    ]).then(() => {
      if (!cancelled) {
        setReadyKey(targetKey);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [resolved.backdropKey, resolved.leftUrl, resolved.rightUrl]);

  const hasAnyUrl = Boolean(resolved.leftUrl || resolved.rightUrl);
  const ready = hasAnyUrl && readyKey === resolved.backdropKey;

  return {
    leftUrl: resolved.leftUrl,
    rightUrl: resolved.rightUrl,
    ready,
    isPortraitMode,
    backdropKey: resolved.backdropKey,
  };
}
