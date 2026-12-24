/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site-wide Liquid Glass Broadcast Announcement Banner mounted once in `App.tsx`.
 * Fetches active announcements from `public.nl_site_announcements` (global OR targeting
 * the current signed-in user) and supports clean per-session dismissal.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  X,
} from 'lucide-react';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import {
  sanitizeSafeHref,
  type AnnouncementSeverity,
  type SiteAnnouncement,
} from '../types/adminCommandCenter.types';

const DISMISSED_STORAGE_KEY = 'nl_dismissed_announcements_v1';

const VALID_SEVERITIES = new Set<AnnouncementSeverity>(['info', 'success', 'warning', 'urgent']);

function normalizeAnnouncementRow(raw: Record<string, unknown>): SiteAnnouncement {
  const sevRaw = String(raw.severity || 'info');
  const severity: AnnouncementSeverity = VALID_SEVERITIES.has(sevRaw as AnnouncementSeverity)
    ? (sevRaw as AnnouncementSeverity)
    : 'info';
  return {
    id: String(raw.id || ''),
    title_ar: String(raw.title_ar ?? raw.title ?? '').trim(),
    body_ar: String(raw.body_ar ?? raw.body ?? '').trim(),
    severity,
    cta_label_ar: raw.cta_label_ar ? String(raw.cta_label_ar).trim() : null,
    cta_url: sanitizeSafeHref(raw.cta_url ? String(raw.cta_url) : null),
    target_user_id: raw.target_user_id ? String(raw.target_user_id) : null,
    is_active: raw.is_active !== false,
    dismissible: raw.dismissible !== false,
    starts_at: raw.starts_at ? String(raw.starts_at) : null,
    ends_at: raw.ends_at ? String(raw.ends_at) : null,
    created_at: String(raw.created_at || new Date().toISOString()),
    updated_at: String(raw.updated_at || new Date().toISOString()),
  };
}

const ANNOUNCEMENTS_CACHE_TTL_MS = 10 * 60 * 1000;
const ANNOUNCEMENTS_COLUMNS =
  'id,title_ar,body_ar,severity,cta_label_ar,cta_url,target_user_id,is_active,dismissible,starts_at,ends_at,created_at,updated_at';

function getAnnouncementsCacheKey(userId: string | null): string {
  return `nl_announcements_v1_${userId ?? 'anon'}`;
}

function filterValidAnnouncements(
  rows: SiteAnnouncement[],
  userId: string | null,
): SiteAnnouncement[] {
  const now = Date.now();
  return rows.filter((row) => {
    if (!row.is_active) return false;
    if (row.target_user_id && row.target_user_id !== userId) return false;
    if (row.starts_at) {
      const startsAtMs = Date.parse(row.starts_at);
      if (Number.isFinite(startsAtMs) && startsAtMs > now) return false;
    }
    if (row.ends_at) {
      const endsAtMs = Date.parse(row.ends_at);
      if (Number.isFinite(endsAtMs) && endsAtMs < now) return false;
    }
    return Boolean((row.title_ar || '').trim() || (row.body_ar || '').trim());
  });
}

function loadCachedAnnouncements(userId: string | null): SiteAnnouncement[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getAnnouncementsCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { fetchedAt?: number; data?: SiteAnnouncement[] };
    if (
      typeof parsed?.fetchedAt !== 'number' ||
      Date.now() - parsed.fetchedAt >= ANNOUNCEMENTS_CACHE_TTL_MS ||
      !Array.isArray(parsed.data)
    ) {
      return null;
    }
    return filterValidAnnouncements(parsed.data, userId);
  } catch {
    return null;
  }
}

function saveCachedAnnouncements(userId: string | null, rows: SiteAnnouncement[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getAnnouncementsCacheKey(userId),
      JSON.stringify({ fetchedAt: Date.now(), data: rows }),
    );
  } catch {
    /* ignore quota */
  }
}

async function fetchActiveAnnouncementsDirect(
  userId: string | null,
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<SiteAnnouncement[]> {
  if (import.meta.env.MODE === 'test') return [];
  const cached = loadCachedAnnouncements(userId);
  if (cached !== null) return cached;

  const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!rawUrl || !supabaseAnonKey) return [];

  const base = rawUrl.replace(/\/+$/, '');
  const endpoint = `${base}/rest/v1/nl_site_announcements?is_active=eq.true&order=created_at.desc&limit=5&select=${ANNOUNCEMENTS_COLUMNS}`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken || supabaseAnonKey}`,
        Accept: 'application/json',
      },
      signal,
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as unknown;
    if (!Array.isArray(payload)) return [];

    const normalized = payload
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => normalizeAnnouncementRow(item));

    const valid = filterValidAnnouncements(normalized, userId);
    saveCachedAnnouncements(userId, valid);
    return valid;
  } catch {
    return [];
  }
}

function loadDismissedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissedIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* ignore */
  }
}

const SEVERITY_STYLES: Record<
  AnnouncementSeverity,
  {
    wrapper: string;
    iconTone: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  info: {
    wrapper: 'border-sky-400/40 bg-sky-950/75 text-sky-50 shadow-[0_8px_28px_rgba(56,189,248,0.22)]',
    iconTone: 'text-sky-300 bg-sky-500/20 border-sky-400/35',
    Icon: Info,
  },
  success: {
    wrapper:
      'border-emerald-400/40 bg-emerald-950/75 text-emerald-50 shadow-[0_8px_28px_rgba(16,185,129,0.22)]',
    iconTone: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/35',
    Icon: CheckCircle2,
  },
  warning: {
    wrapper:
      'border-amber-400/45 bg-amber-950/80 text-amber-50 shadow-[0_8px_28px_rgba(245,158,11,0.24)]',
    iconTone: 'text-amber-300 bg-amber-500/20 border-amber-400/35',
    Icon: AlertTriangle,
  },
  urgent: {
    wrapper:
      'border-rose-400/50 bg-rose-950/85 text-rose-50 shadow-[0_8px_28px_rgba(244,63,94,0.28)]',
    iconTone: 'text-rose-300 bg-rose-500/25 border-rose-400/40',
    Icon: AlertOctagon,
  },
};

export const GlobalBroadcastBanner: React.FC = () => {
  const auth = useAuthSessionOptional();
  const authLoading = Boolean(auth?.loading);
  const userId = auth?.user?.id ?? null;
  const accessToken = auth?.session?.access_token ?? null;

  const accessTokenRef = useRef<string | null>(accessToken);
  accessTokenRef.current = accessToken;

  const [announcements, setAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedIds());

  useEffect(() => {
    if (authLoading) return;
    let mounted = true;
    const controller = new AbortController();
    void fetchActiveAnnouncementsDirect(userId, accessTokenRef.current, controller.signal).then(
      (rows) => {
        if (mounted) setAnnouncements(rows);
      },
    );
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [authLoading, userId]);

  const activeItem = useMemo(() => {
    return announcements.find((a) => !dismissedIds.has(a.id)) ?? null;
  }, [announcements, dismissedIds]);

  if (!activeItem || typeof document === 'undefined') return null;

  const styleDef = SEVERITY_STYLES[activeItem.severity] ?? SEVERITY_STYLES.info;
  const Icon = styleDef.Icon;
  const safeHref = sanitizeSafeHref(activeItem.cta_url);

  const handleDismiss = () => {
    const next = new Set(dismissedIds);
    next.add(activeItem.id);
    setDismissedIds(next);
    saveDismissedIds(next);
  };

  return createPortal(
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      data-nl-agent-ignore="true"
      className="fixed top-[calc(max(10px,env(safe-area-inset-top,0px))+56px)] inset-x-3 z-[var(--nl-z-banner,10690)] flex justify-center pointer-events-none"
    >
      <div
        className={`pointer-events-auto w-full max-w-3xl rounded-2xl border px-4 py-2.5 backdrop-blur-xl transition-all ${styleDef.wrapper}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${styleDef.iconTone}`}
            >
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              {activeItem.title_ar && (
                <p className="text-xs font-extrabold m-0 truncate">{activeItem.title_ar}</p>
              )}
              {activeItem.body_ar && (
                <p className="text-[11px] opacity-90 m-0 line-clamp-2">{activeItem.body_ar}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {safeHref && (
              <a
                href={safeHref}
                target={safeHref.startsWith('http') ? '_blank' : undefined}
                rel={safeHref.startsWith('http') ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/25 transition"
              >
                <span>{activeItem.cta_label_ar || 'عرض التفاصيل'}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {activeItem.dismissible && (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="إغلاق الإعلان"
                className="inline-flex h-11 w-11 lg:h-7 lg:w-7 items-center justify-center rounded-lg border border-white/15 bg-black/25 text-white/85 hover:bg-black/45 hover:text-white cursor-pointer transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
