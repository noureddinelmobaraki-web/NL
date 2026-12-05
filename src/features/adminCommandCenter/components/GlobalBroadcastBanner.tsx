/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site-wide Liquid Glass Broadcast Announcement Banner mounted once in `App.tsx`.
 * Fetches active announcements from `public.nl_site_announcements` (global OR targeting
 * the current signed-in user) and supports clean per-session dismissal.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  X,
} from 'lucide-react';
import { useAuthOptional } from '../../../context/AuthContext';
import { fetchActiveAnnouncementsForUser } from '../services/adminCommandService';
import {
  sanitizeSafeHref,
  type AnnouncementSeverity,
  type SiteAnnouncement,
} from '../types/adminCommandCenter.types';

const DISMISSED_STORAGE_KEY = 'nl_dismissed_announcements_v1';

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
  const auth = useAuthOptional();
  const userId = auth?.user?.id ?? null;

  const [announcements, setAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedIds());

  useEffect(() => {
    let mounted = true;
    void fetchActiveAnnouncementsForUser(userId).then((rows) => {
      if (mounted) setAnnouncements(rows);
    });
    return () => {
      mounted = false;
    };
  }, [userId]);

  const activeItem = useMemo(() => {
    return announcements.find((a) => !dismissedIds.has(a.id)) ?? null;
  }, [announcements, dismissedIds]);

  if (!activeItem) return null;

  const styleDef = SEVERITY_STYLES[activeItem.severity] ?? SEVERITY_STYLES.info;
  const Icon = styleDef.Icon;
  const safeHref = sanitizeSafeHref(activeItem.cta_url);

  const handleDismiss = () => {
    const next = new Set(dismissedIds);
    next.add(activeItem.id);
    setDismissedIds(next);
    saveDismissedIds(next);
  };

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="fixed top-3 inset-x-3 z-[9200] flex justify-center pointer-events-none"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/25 text-white/85 hover:bg-black/45 hover:text-white cursor-pointer transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
