/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site-wide runtime control hook reading `public.nl_site_control_settings` (`id = 'global'`).
 * Provides live maintenance mode, hidden Solar Launcher orbs, disabled AI studios,
 * and featured site items with shared in-memory synchronization across components.
 */

import { useCallback, useEffect, useState } from 'react';
import { fetchSiteControlSettings } from '../services/adminCommandService';
import {
  DEFAULT_SITE_CONTROL_SETTINGS,
  type FeaturedSiteItem,
  type SiteControlSettings,
} from '../types/adminCommandCenter.types';
import type { StudioConfigId } from '../../studioAdmin/studioAdminTypes';
import type { SolarOrbSpec } from '../../../components/launcher/solarCatalog';

const SITE_CONTROL_CACHE_KEY = 'nl_site_control_settings_v1';

type SettingsListener = (next: SiteControlSettings) => void;
const listeners = new Set<SettingsListener>();

let cachedSettings: SiteControlSettings = loadInitialSettings();
let bootFetched = false;
let inflightFetch: Promise<SiteControlSettings> | null = null;

function loadInitialSettings(): SiteControlSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  try {
    const raw = window.sessionStorage.getItem(SITE_CONTROL_CACHE_KEY);
    if (!raw) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SiteControlSettings>;
    return {
      ...DEFAULT_SITE_CONTROL_SETTINGS,
      ...parsed,
      maintenance_sections: Array.isArray(parsed.maintenance_sections)
        ? parsed.maintenance_sections
        : [],
      hidden_solar_orbs: Array.isArray(parsed.hidden_solar_orbs)
        ? parsed.hidden_solar_orbs
        : [],
      disabled_studios: Array.isArray(parsed.disabled_studios)
        ? (parsed.disabled_studios as StudioConfigId[])
        : [],
      featured_items: Array.isArray(parsed.featured_items) ? parsed.featured_items : [],
    };
  } catch {
    return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  }
}

export function broadcastSiteControlSettings(next: SiteControlSettings): void {
  cachedSettings = next;
  bootFetched = true;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SITE_CONTROL_CACHE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      /* ignore listener errors */
    }
  });
}

async function fetchOnceOrRefresh(force = false): Promise<SiteControlSettings> {
  if (!force && bootFetched) return cachedSettings;
  if (inflightFetch && !force) return inflightFetch;

  const promise = fetchSiteControlSettings()
    .then((remote) => {
      broadcastSiteControlSettings(remote);
      return remote;
    })
    .catch(() => cachedSettings)
    .finally(() => {
      inflightFetch = null;
    });

  inflightFetch = promise;
  return promise;
}

/**
 * Pure helper for Solar Launcher orb visibility:
 * - Regular users/guests NEVER see orbs in `hiddenSolarOrbs`.
 * - Admin sees ALL orbs, with `isAdminHidden: true` so the UI renders a subtle "مخفي" tag.
 */
export function resolveSolarOrbsVisibility(
  orbs: readonly SolarOrbSpec[],
  hiddenSolarOrbs: readonly string[],
  isAdminUser: boolean,
): Array<SolarOrbSpec & { isAdminHidden: boolean }> {
  const hiddenSet = new Set(hiddenSolarOrbs);
  if (isAdminUser) {
    return orbs.map((orb) => ({
      ...orb,
      isAdminHidden: hiddenSet.has(orb.id),
    }));
  }
  return orbs
    .filter((orb) => !hiddenSet.has(orb.id))
    .map((orb) => ({
      ...orb,
      isAdminHidden: false,
    }));
}

export interface SiteControlRuntimeState {
  settings: SiteControlSettings;
  maintenanceGlobal: boolean;
  maintenanceMessageAr: string;
  maintenanceSections: string[];
  hiddenSolarOrbs: string[];
  disabledStudios: StudioConfigId[];
  featuredItems: FeaturedSiteItem[];
  loading: boolean;
  refresh: () => Promise<SiteControlSettings>;
}

export function useSiteControlRuntime(): SiteControlRuntimeState {
  const [settings, setSettings] = useState<SiteControlSettings>(() => cachedSettings);
  const [loading, setLoading] = useState<boolean>(!bootFetched);

  useEffect(() => {
    listeners.add(setSettings);
    let mounted = true;
    if (!bootFetched) {
      void fetchOnceOrRefresh(false).finally(() => {
        if (mounted) setLoading(false);
      });
    } else {
      setLoading(false);
    }
    return () => {
      mounted = false;
      listeners.delete(setSettings);
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      return await fetchOnceOrRefresh(true);
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    settings,
    maintenanceGlobal: settings.maintenance_global,
    maintenanceMessageAr: settings.maintenance_message_ar,
    maintenanceSections: settings.maintenance_sections,
    hiddenSolarOrbs: settings.hidden_solar_orbs,
    disabledStudios: settings.disabled_studios,
    featuredItems: settings.featured_items,
    loading,
    refresh,
  };
}
