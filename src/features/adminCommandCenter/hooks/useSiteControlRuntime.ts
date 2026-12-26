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
  WHEEL_HUD_INVERT_SENTINEL,
  sanitizeSafeHref,
  type FeaturedSiteItem,
  type SiteControlSettings,
  type WheelHudStyle,
} from '../types/adminCommandCenter.types';
import { VALID_STUDIO_IDS, type StudioConfigId } from '../../studioAdmin/studioAdminTypes';
import type { SolarOrbSpec } from '../../../components/launcher/solarCatalog';
import { fetchPublicBootstrap } from '../../../core/bootstrapClient';

const SITE_CONTROL_CACHE_KEY = 'nl_site_control_settings_v2';
const SITE_CONTROL_TTL_MS = 10 * 60 * 1000;
const SITE_CONTROL_BACKOFF_MS = 5 * 60 * 1000;
const SITE_CONTROL_COLUMNS =
  'id,maintenance_global,maintenance_message_ar,maintenance_sections,hidden_solar_orbs,disabled_studios,featured_items,updated_at,updated_by';

interface SiteControlStorageEnvelope {
  data: SiteControlSettings;
  fetchedAt: number;
  backoffUntil?: number;
}

function normalizeSiteControlRow(raw: Record<string, unknown> | null): SiteControlSettings {
  if (!raw) return { ...DEFAULT_SITE_CONTROL_SETTINGS };
  const rawSections = Array.isArray(raw.maintenance_sections)
    ? raw.maintenance_sections.map((s) => String(s)).filter(Boolean)
    : [];
  const rawHiddenOrbs = Array.isArray(raw.hidden_solar_orbs)
    ? raw.hidden_solar_orbs.map((s) => String(s)).filter(Boolean)
    : [];
  const wheelHudStyle: WheelHudStyle = rawHiddenOrbs.includes(WHEEL_HUD_INVERT_SENTINEL)
    ? 'invert'
    : 'transparent';
  const cleanHiddenOrbs = rawHiddenOrbs.filter((s) => !s.startsWith('__ui:'));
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
    hidden_solar_orbs: cleanHiddenOrbs,
    disabled_studios: rawDisabledStudios,
    featured_items: rawFeatured,
    wheel_hud_style: wheelHudStyle,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
    updated_by: typeof raw.updated_by === 'string' ? raw.updated_by : null,
  };
}

function persistSiteControlEnvelope(envelope: SiteControlStorageEnvelope): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SITE_CONTROL_CACHE_KEY, JSON.stringify(envelope));
  } catch {
    /* ignore quota */
  }
}

async function fetchSiteControlSettingsPublic(): Promise<{
  ok: boolean;
  backoff?: boolean;
  data: SiteControlSettings;
}> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey || import.meta.env.MODE === 'test') {
    return { ok: true, data: { ...DEFAULT_SITE_CONTROL_SETTINGS } };
  }
  try {
    const bootstrap = await fetchPublicBootstrap();
    if (bootstrap?.settings) {
      return { ok: true, data: normalizeSiteControlRow(bootstrap.settings) };
    }
    const base = String(supabaseUrl).replace(/\/+$/, '');
    const res = await fetch(
      `${base}/rest/v1/nl_site_control_settings?id=eq.global&select=${SITE_CONTROL_COLUMNS}&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: String(supabaseAnonKey),
          Authorization: `Bearer ${String(supabaseAnonKey)}`,
          Accept: 'application/json',
        },
      },
    );
    if (!res.ok) {
      const shouldBackoff = res.status === 402 || res.status === 429 || res.status >= 500;
      return { ok: false, backoff: shouldBackoff, data: cachedSettings };
    }
    const rows = (await res.json()) as unknown;
    const row = Array.isArray(rows)
      ? (rows[0] as Record<string, unknown> | undefined) ?? null
      : rows && typeof rows === 'object'
        ? (rows as Record<string, unknown>)
        : null;
    return { ok: true, data: normalizeSiteControlRow(row) };
  } catch {
    return { ok: false, backoff: false, data: cachedSettings };
  }
}

type SettingsListener = (next: SiteControlSettings) => void;
const listeners = new Set<SettingsListener>();

function loadInitialEnvelope(): {
  settings: SiteControlSettings;
  fresh: boolean;
  backoffUntil: number;
} {
  if (typeof window === 'undefined') {
    return { settings: { ...DEFAULT_SITE_CONTROL_SETTINGS }, fresh: false, backoffUntil: 0 };
  }
  try {
    const raw = window.localStorage.getItem(SITE_CONTROL_CACHE_KEY);
    if (!raw) {
      return { settings: { ...DEFAULT_SITE_CONTROL_SETTINGS }, fresh: false, backoffUntil: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<SiteControlStorageEnvelope>;
    const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : null;
    const rawCachedOrbs = Array.isArray(data?.hidden_solar_orbs)
      ? data.hidden_solar_orbs.map((s) => String(s)).filter(Boolean)
      : [];
    const cachedWheelHudStyle: WheelHudStyle =
      data?.wheel_hud_style === 'invert' || rawCachedOrbs.includes(WHEEL_HUD_INVERT_SENTINEL)
        ? 'invert'
        : 'transparent';
    const settings: SiteControlSettings = data
      ? {
          ...DEFAULT_SITE_CONTROL_SETTINGS,
          ...data,
          maintenance_sections: Array.isArray(data.maintenance_sections)
            ? data.maintenance_sections
            : [],
          hidden_solar_orbs: rawCachedOrbs.filter((s) => !s.startsWith('__ui:')),
          disabled_studios: Array.isArray(data.disabled_studios)
            ? (data.disabled_studios as StudioConfigId[])
            : [],
          featured_items: Array.isArray(data.featured_items) ? data.featured_items : [],
          wheel_hud_style: cachedWheelHudStyle,
        }
      : { ...DEFAULT_SITE_CONTROL_SETTINGS };
    const fetchedAt = typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : 0;
    const backoffUntil = typeof parsed.backoffUntil === 'number' ? parsed.backoffUntil : 0;
    const now = Date.now();
    const fresh = fetchedAt > 0 && now - fetchedAt < SITE_CONTROL_TTL_MS;
    return { settings, fresh, backoffUntil };
  } catch {
    return { settings: { ...DEFAULT_SITE_CONTROL_SETTINGS }, fresh: false, backoffUntil: 0 };
  }
}

const initialEnvelope = loadInitialEnvelope();
let cachedSettings: SiteControlSettings = initialEnvelope.settings;
let bootFetched = initialEnvelope.fresh;
let backoffUntilMs = initialEnvelope.backoffUntil;
let inflightFetch: Promise<SiteControlSettings> | null = null;

export function broadcastSiteControlSettings(next: SiteControlSettings): void {
  cachedSettings = next;
  bootFetched = true;
  backoffUntilMs = 0;
  persistSiteControlEnvelope({ data: next, fetchedAt: Date.now() });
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
  if (!force && backoffUntilMs > Date.now()) {
    bootFetched = true;
    return cachedSettings;
  }
  if (inflightFetch && !force) return inflightFetch;

  const promise = fetchSiteControlSettingsPublic()
    .then((result) => {
      if (result.ok) {
        broadcastSiteControlSettings(result.data);
        return result.data;
      }
      if (result.backoff) {
        backoffUntilMs = Date.now() + SITE_CONTROL_BACKOFF_MS;
        persistSiteControlEnvelope({
          data: cachedSettings,
          fetchedAt: 0,
          backoffUntil: backoffUntilMs,
        });
      }
      bootFetched = true;
      return cachedSettings;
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
  wheelHudStyle: WheelHudStyle;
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
    wheelHudStyle: settings.wheel_hud_style,
    loading,
    refresh,
  };
}
