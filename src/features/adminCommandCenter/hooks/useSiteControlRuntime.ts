/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site-wide runtime control hook reading `public.nl_site_control_settings` (`id = 'global'`).
 * Provides live maintenance mode, hidden Solar Launcher orbs, disabled AI studios,
 * and featured site items with shared in-memory synchronization across components.
 *
 * Uses lightweight native `fetch()` against Supabase PostgREST directly so cold anonymous
 * boot never pulls `adminCommandService.ts` or `@supabase/supabase-js` (~205 KB) into
 * the initial JS bundle.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_SITE_CONTROL_SETTINGS,
  sanitizeSafeHref,
  type FeaturedSiteItem,
  type SiteControlSettings,
} from '../types/adminCommandCenter.types';
import type { StudioConfigId } from '../../studioAdmin/studioAdminTypes';
import type { SolarOrbSpec } from '../../../components/launcher/solarCatalog';

const SITE_CONTROL_CACHE_KEY = 'nl_site_control_settings_v1';

const VALID_STUDIO_IDS: readonly StudioConfigId[] = [
  'aiImages',
  'photoLab',
  'aiVideo',
  'voiceCloning',
  'aiMusic',
  'aiStyleLab',
];

function normalizeSiteControlRow(raw: Record<string, unknown> | null): SiteControlSettings {
  if (!raw) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  const rawSections = Array.isArray(raw.maintenance_sections)
    ? raw.maintenance_sections.map((s) => String(s)).filter(Boolean)
    : [];
  const rawHiddenOrbs = Array.isArray(raw.hidden_solar_orbs)
    ? raw.hidden_solar_orbs.map((s) => String(s)).filter(Boolean)
    : [];
  const rawDisabledStudios = Array.isArray(raw.disabled_studios)
    ? raw.disabled_studios
        .map((s) => String(s))
        .filter((s): s is StudioConfigId => (VALID_STUDIO_IDS as readonly string[]).includes(s))
    : [];
  const rawFeatured = Array.isArray(raw.featured_items)
    ? (raw.featured_items as Record<string, unknown>[]).map((item, idx): FeaturedSiteItem => ({
        id: String(item.id ?? `feat-${idx + 1}`),
        title_ar: String(item.title_ar ?? ''),
        subtitle_ar: typeof item.subtitle_ar === 'string' ? item.subtitle_ar : undefined,
        section: String(item.section ?? 'home'),
        route_url: sanitizeSafeHref(typeof item.route_url === 'string' ? item.route_url : '/') ?? '/',
        badge_ar: typeof item.badge_ar === 'string' ? item.badge_ar : undefined,
        priority: Number.isFinite(Number(item.priority)) ? Number(item.priority) : idx + 1,
        active: item.active !== false,
      }))
    : [];

  return {
    id: 'global',
    maintenance_global: Boolean(raw.maintenance_global),
    maintenance_message_ar:
      typeof raw.maintenance_message_ar === 'string' && raw.maintenance_message_ar.trim()
        ? raw.maintenance_message_ar
        : DEFAULT_SITE_CONTROL_SETTINGS.maintenance_message_ar,
    maintenance_sections: rawSections,
    hidden_solar_orbs: rawHiddenOrbs,
    disabled_studios: rawDisabledStudios,
    featured_items: rawFeatured,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    updated_by: typeof raw.updated_by === 'string' ? raw.updated_by : null,
  };
}

async function fetchSiteControlSettingsPublic(): Promise<SiteControlSettings> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey || import.meta.env.MODE === 'test') {
    return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  }
  try {
    const base = String(supabaseUrl).replace(/\/+$/, '');
    const res = await fetch(
      `${base}/rest/v1/nl_site_control_settings?id=eq.global&select=*&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: String(supabaseAnonKey),
          Authorization: `Bearer ${String(supabaseAnonKey)}`,
          Accept: 'application/json',
        },
      },
    );
    if (!res.ok) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
    const rows = (await res.json()) as unknown;
    const row = Array.isArray(rows)
      ? (rows[0] as Record<string, unknown> | undefined) ?? null
      : rows && typeof rows === 'object'
        ? (rows as Record<string, unknown>)
        : null;
    return normalizeSiteControlRow(row);
  } catch {
    return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  }
}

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

  const promise = fetchSiteControlSettingsPublic()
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
