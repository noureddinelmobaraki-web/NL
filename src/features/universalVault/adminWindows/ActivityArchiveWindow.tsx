/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only All-Pages Activity Archive Window (`/admin/archive/activity`).
 * - Groups daily session logs cleanly by User -> Day -> Session.
 * - Provides Domain filter pills and lazy-loaded chronological timelines via `fetchAdminVaultJson`.
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  Compass,
  Film,
  Gamepad2,
  Loader2,
  Music,
  Palette,
  Sparkles,
  UserCheck,
  UserX,
} from 'lucide-react';
import { fetchAdminVaultJson } from '../universalVaultClient';
import {
  UNIVERSAL_TOOL_LABELS_AR,
  type UniversalVaultRecord,
} from '../universalVaultTypes';
import type { VaultActivityDomain, VaultActivityEvent } from '../vaultActivityQueue';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
  type AdminArchiveRenderContext,
} from './AdminArchiveWindowShell';

export interface ActivityArchiveWindowProps {
  onClose: () => void;
}

type DomainFilter = 'all' | VaultActivityDomain;

const DOMAIN_FILTERS: ReadonlyArray<{ id: DomainFilter; label: string; cls: string }> = [
  { id: 'all', label: 'الكل', cls: 'border-white/15 bg-white/8 text-white' },
  { id: 'cinema', label: 'السينما والأنمي', cls: 'border-rose-400/35 bg-rose-500/15 text-rose-200' },
  { id: 'music_books', label: 'الموسيقى والكتب', cls: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200' },
  { id: 'poetry_art', label: 'الشعر والفن', cls: 'border-amber-400/35 bg-amber-500/15 text-amber-200' },
  { id: 'games', label: 'الألعاب', cls: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200' },
  { id: 'nav_search', label: 'التنقل والبحث', cls: 'border-sky-400/35 bg-sky-500/15 text-sky-200' },
  { id: 'studios', label: 'الاستوديوهات', cls: 'border-violet-400/35 bg-violet-500/15 text-violet-200' },
];

const DOMAIN_BADGE_MAP: Record<string, string> = {
  cinema: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
  music_books: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  poetry_art: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  games: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200',
  nav_search: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
  studios: 'border-violet-400/30 bg-violet-500/15 text-violet-200',
};

function DomainIcon({ domain }: { domain: string }) {
  switch (domain) {
    case 'cinema':
      return <Film className="h-3.5 w-3.5" />;
    case 'music_books':
      return <Music className="h-3.5 w-3.5" />;
    case 'poetry_art':
      return <Palette className="h-3.5 w-3.5" />;
    case 'games':
      return <Gamepad2 className="h-3.5 w-3.5" />;
    case 'studios':
      return <Sparkles className="h-3.5 w-3.5" />;
    default:
      return <Compass className="h-3.5 w-3.5" />;
  }
}

interface SessionJsonDoc {
  events?: VaultActivityEvent[];
}

function getRecordDayKey(item: UniversalVaultRecord): string {
  const raw = item.payload?.dateKey;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  const d = new Date(item.createdAt || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const ActivityArchiveContent: React.FC<AdminArchiveRenderContext> = ({
  items,
  loading,
  adminEmail,
  busyId,
  onRestore,
  onRequestPurge,
}) => {
  const [domainFilter, setDomainFilter] = useState<DomainFilter>('all');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [sessionEventsMap, setSessionEventsMap] = useState<Record<string, VaultActivityEvent[]>>({});
  const [loadingKeys, setLoadingKeys] = useState<Record<string, boolean>>({});

  const filteredItems = useMemo(() => {
    if (domainFilter === 'all') return items;
    return items.filter((item) => {
      const key = `${item.userKey}:${item.id}`;
      const loadedEvents = sessionEventsMap[key];
      if (Array.isArray(loadedEvents)) {
        return loadedEvents.some((ev) => ev.domain === domainFilter);
      }
      const domains = Array.isArray(item.payload?.domains) ? item.payload.domains : [];
      return domains.includes(domainFilter);
    });
  }, [items, domainFilter, sessionEventsMap]);

  // Group by User -> Day -> Sessions
  const groupedByUser = useMemo(() => {
    const userMap = new Map<
      string,
      {
        userKey: string;
        authorName: string;
        authorEmail?: string;
        isGuest: boolean;
        latestAt: number;
        days: Map<string, UniversalVaultRecord[]>;
      }
    >();

    for (const item of filteredItems) {
      let userGroup = userMap.get(item.userKey);
      if (!userGroup) {
        userGroup = {
          userKey: item.userKey,
          authorName: item.authorName || (item.isGuest ? 'زائر بدون حساب' : 'مستخدم NL'),
          authorEmail: item.authorEmail,
          isGuest: item.isGuest,
          latestAt: item.updatedAt || item.createdAt,
          days: new Map(),
        };
        userMap.set(item.userKey, userGroup);
      }
      if ((item.updatedAt || item.createdAt) > userGroup.latestAt) {
        userGroup.latestAt = item.updatedAt || item.createdAt;
      }
      const dayKey = getRecordDayKey(item);
      const dayList = userGroup.days.get(dayKey) || [];
      dayList.push(item);
      userGroup.days.set(dayKey, dayList);
    }

    return Array.from(userMap.values()).sort((a, b) => b.latestAt - a.latestAt);
  }, [filteredItems]);

  const toggleExpandSession = (item: UniversalVaultRecord) => {
    const key = `${item.userKey}:${item.id}`;
    const nextOpen = !expandedKeys[key];
    setExpandedKeys((prev) => ({ ...prev, [key]: nextOpen }));

    if (nextOpen && !sessionEventsMap[key] && item.fileUrl && adminEmail) {
      setLoadingKeys((prev) => ({ ...prev, [key]: true }));
      void fetchAdminVaultJson<SessionJsonDoc>(item.fileUrl, adminEmail)
        .then((doc) => {
          if (doc && Array.isArray(doc.events)) {
            setSessionEventsMap((prev) => ({ ...prev, [key]: doc.events! }));
          }
        })
        .catch(() => {
          /* fallback to payload preview */
        })
        .finally(() => {
          setLoadingKeys((prev) => ({ ...prev, [key]: false }));
        });
    }
  };

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>جاري تحميل سجل النشاط الشامل...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Domain Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {DOMAIN_FILTERS.map((df) => {
          const active = domainFilter === df.id;
          return (
            <button
              key={df.id}
              type="button"
              onClick={() => setDomainFilter(df.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? `${df.cls} ring-1 ring-white/30`
                  : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
              }`}
            >
              {df.id !== 'all' && <DomainIcon domain={df.id} />}
              <span>{df.label}</span>
            </button>
          );
        })}
      </div>

      {groupedByUser.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
          لا توجد سجلات نشاط مطابقة للفلاتر الحالية.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByUser.map((userGroup) => {
            const sortedDays = Array.from(userGroup.days.entries()).sort((a, b) =>
              b[0].localeCompare(a[0]),
            );
            return (
              <section
                key={userGroup.userKey}
                className="rounded-2xl border border-white/10 bg-white/[0.025] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-white/[0.02] px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {userGroup.isGuest ? (
                      <UserX className="h-4 w-4 shrink-0 text-white/50" />
                    ) : (
                      <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    )}
                    <span className="text-sm font-semibold text-white truncate">
                      {userGroup.isGuest ? 'زائر بدون حساب' : userGroup.authorName}
                    </span>
                    {userGroup.authorEmail && (
                      <span className="text-xs text-white/50 truncate" dir="ltr">
                        {userGroup.authorEmail}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-white/45" dir="ltr">
                    {userGroup.userKey}
                  </span>
                </div>

                <div className="p-4 space-y-4">
                  {sortedDays.map(([dayKey, sessions]) => (
                    <div key={dayKey} className="space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200/90">
                        <CalendarDays className="h-3.5 w-3.5" />
                        <span className="font-mono" dir="ltr">
                          {dayKey}
                        </span>
                        <span className="text-white/45 font-normal">
                          · {sessions.length} جلسة
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {sessions.map((item) => {
                          const key = `${item.userKey}:${item.id}`;
                          const isOpen = Boolean(expandedKeys[key]);
                          const isLoadingEvents = Boolean(loadingKeys[key]);
                          const loadedEvents = sessionEventsMap[key];
                          const eventsToShow = (loadedEvents || []).filter(
                            (ev) => domainFilter === 'all' || ev.domain === domainFilter,
                          );
                          const eventCount =
                            loadedEvents?.length ?? (Number(item.payload?.eventCount) || 0);
                          const domains = Array.isArray(item.payload?.domains)
                            ? (item.payload.domains as string[])
                            : [];

                          return (
                            <div
                              key={key}
                              className="rounded-xl border border-white/10 bg-black/35 overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => toggleExpandSession(item)}
                                className="w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-right hover:bg-white/[0.04] transition"
                              >
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <Activity className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                                  <span className="text-xs font-semibold text-white truncate">
                                    {item.title}
                                  </span>
                                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/75 tabular-nums">
                                    {eventCount} حدث
                                  </span>
                                  {domains.slice(0, 4).map((d) => (
                                    <span
                                      key={d}
                                      className={`rounded border px-1.5 py-0.5 text-[10px] ${
                                        DOMAIN_BADGE_MAP[d] || 'border-white/10 bg-white/5 text-white/65'
                                      }`}
                                    >
                                      {DOMAIN_FILTERS.find((f) => f.id === d)?.label || d}
                                    </span>
                                  ))}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-white/50">
                                  <span>{formatArchiveDateTime(item.updatedAt || item.createdAt)}</span>
                                  {isOpen ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronLeft className="h-4 w-4" />
                                  )}
                                </div>
                              </button>

                              {isOpen && (
                                <div className="border-t border-white/8 px-3.5 py-3 space-y-3">
                                  {isLoadingEvents ? (
                                    <div className="flex items-center gap-2 py-3 text-xs text-white/55">
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      <span>جاري تحميل التسلسل الزمني للجلسة...</span>
                                    </div>
                                  ) : eventsToShow.length > 0 ? (
                                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                                      {[...eventsToShow]
                                        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
                                        .map((ev, idx) => (
                                          <div
                                            key={idx}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.025] px-2.5 py-1.5 text-[11px]"
                                          >
                                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                                              <span
                                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
                                                  DOMAIN_BADGE_MAP[ev.domain] ||
                                                  'border-white/10 bg-white/5 text-white/65'
                                                }`}
                                              >
                                                <DomainIcon domain={ev.domain} />
                                                <span>{UNIVERSAL_TOOL_LABELS_AR[ev.tool] || ev.tool}</span>
                                              </span>
                                              <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-white/70">
                                                {ev.action}
                                              </span>
                                              <span className="text-white/90 truncate">{ev.title}</span>
                                            </div>
                                            <span className="font-mono text-[10px] text-white/45 tabular-nums shrink-0">
                                              {formatArchiveDateTime(ev.ts)}
                                            </span>
                                          </div>
                                        ))}
                                    </div>
                                  ) : (
                                    <p className="text-xs text-white/55">{item.summary}</p>
                                  )}

                                  <AdminArchiveItemFooter
                                    item={item}
                                    busyId={busyId}
                                    onRestore={onRestore}
                                    onRequestPurge={onRequestPurge}
                                    compact
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ActivityArchiveWindow: React.FC<ActivityArchiveWindowProps> = ({ onClose }) => (
  <AdminArchiveWindowShell slug="activity" categoryFilter="activity" onClose={onClose}>
    {(ctx) => <ActivityArchiveContent {...ctx} />}
  </AdminArchiveWindowShell>
);
