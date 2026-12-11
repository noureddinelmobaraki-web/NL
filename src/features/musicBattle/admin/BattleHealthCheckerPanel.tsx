import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ImageOff,
  PowerOff,
  RefreshCw,
  ShieldCheck,
  VolumeX,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import {
  BATTLE_WORKER_BASE,
  resolveBatchPreviewsViaWorker,
} from '../services/battleApiClient';
import type { BattleCompetitor, BattleProvider } from '../types/battleTypes';
import type { AdminBattleCompetitorRow } from './adminBattleTypes';

export interface BattleHealthCheckerPanelProps {
  competitors: readonly AdminBattleCompetitorRow[];
  onRefreshLeague: () => void;
}

interface EndpointProbeResult {
  id: string;
  label: string;
  ok: boolean;
  status: number;
  latencyMs: number;
  detail: string;
}

interface CompetitorHealthFlag {
  competitor: AdminBattleCompetitorRow;
  previewOk: boolean;
  coverOk: boolean;
}

interface HealthAuditSummary {
  scanned: number;
  healthy: number;
  brokenPreview: number;
  brokenCover: number;
  flagged: CompetitorHealthFlag[];
}

async function probeEndpoint(
  id: string,
  label: string,
  url: string,
  extractCount?: (json: Record<string, unknown>) => number | null,
): Promise<EndpointProbeResult> {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);

  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const elapsed = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started,
    );
    let detail = `HTTP ${res.status}`;
    if (res.ok && extractCount) {
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const count = payload ? extractCount(payload) : null;
      if (typeof count === 'number') detail = `HTTP ${res.status} · ${count} items`;
    }
    return { id, label, ok: res.ok, status: res.status, latencyMs: elapsed, detail };
  } catch {
    const elapsed = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started,
    );
    return { id, label, ok: false, status: 0, latencyMs: elapsed, detail: 'Network / Timeout' };
  } finally {
    clearTimeout(timer);
  }
}

function probeImageLoad(url?: string | null): Promise<boolean> {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed.startsWith('https://')) return Promise.resolve(false);
  if (typeof Image === 'undefined') return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 4000);
    img.referrerPolicy = 'no-referrer';
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = trimmed;
  });
}

function toStubCompetitor(row: AdminBattleCompetitorRow): BattleCompetitor {
  const provider: BattleProvider =
    row.provider === 'deezer' || row.provider === 'itunes' || row.provider === 'openverse'
      ? row.provider
      : 'itunes';
  return {
    id: row.id,
    provider,
    externalId: row.external_id,
    backupSources: [],
    competitorType: 'track',
    title: row.title,
    artistName: row.artist_name,
    countryCode: row.country_code,
    coverUrl: row.cover_url ?? undefined,
    previewUrl: row.preview_url ?? undefined,
    eloRating: row.elo_rating,
    rd: 200,
    matchesPlayed: row.wins + row.losses,
    wins: row.wins,
    draws: 0,
    losses: row.losses,
    votesFor: row.wins,
    votesAgainst: row.losses,
    division: 1,
    recentForm: [],
    isActive: row.is_active,
    isPinned: row.is_pinned,
  };
}

async function runBoundedCoverProbes(
  rows: readonly AdminBattleCompetitorRow[],
  concurrency = 4,
): Promise<Map<string, boolean>> {
  const result = new Map<string, boolean>();
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < rows.length) {
      const item = rows[cursor];
      cursor += 1;
      if (!item) continue;
      result.set(item.id, await probeImageLoad(item.cover_url));
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, rows.length) }, () => worker()),
  );
  return result;
}

async function auditCompetitorSlice(
  activeSlice: readonly AdminBattleCompetitorRow[],
): Promise<HealthAuditSummary> {
  const stubs = activeSlice.map(toStubCompetitor);
  const batchChunks: BattleCompetitor[][] = [];
  for (let i = 0; i < stubs.length; i += 16) {
    batchChunks.push(stubs.slice(i, i + 16));
  }

  const [coverMap, ...resolvedBatches] = await Promise.all([
    runBoundedCoverProbes(activeSlice, 4),
    ...batchChunks.map((chunk) => resolveBatchPreviewsViaWorker(chunk)),
  ]);

  const mergedPreviews: Record<string, string> = {};
  for (const batch of resolvedBatches) Object.assign(mergedPreviews, batch);

  let healthy = 0;
  let brokenPreview = 0;
  let brokenCover = 0;
  const flagged: CompetitorHealthFlag[] = [];

  for (const row of activeSlice) {
    const token = `${row.provider}:${row.external_id}`;
    const hasResolved = Boolean(mergedPreviews[token] || mergedPreviews[row.id]);
    const hasDirect =
      typeof row.preview_url === 'string' && row.preview_url.trim().startsWith('https://');
    const previewOk = hasResolved || hasDirect;
    const coverOk = coverMap.get(row.id) ?? false;

    if (!previewOk) brokenPreview += 1;
    if (!coverOk) brokenCover += 1;
    if (previewOk && coverOk) healthy += 1;
    else flagged.push({ competitor: row, previewOk, coverOk });
  }

  return { scanned: activeSlice.length, healthy, brokenPreview, brokenCover, flagged };
}

const HealthAuditReportView: React.FC<{
  summary: HealthAuditSummary;
  deactivatingId: string | null;
  onDeactivate: (id: string) => void;
}> = ({ summary, deactivatingId, onDeactivate }) => (
  <div className="space-y-4 pt-2 border-t border-white/10">
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
        <div className="text-[11px] text-slate-400">Scanned</div>
        <div className="text-lg font-extrabold font-mono text-white">{summary.scanned}</div>
      </div>
      <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3">
        <div className="text-[11px] text-emerald-200">Healthy</div>
        <div className="text-lg font-extrabold font-mono text-emerald-300">{summary.healthy}</div>
      </div>
      <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3">
        <div className="text-[11px] text-amber-200">Missing/Broken Preview</div>
        <div className="text-lg font-extrabold font-mono text-amber-300">{summary.brokenPreview}</div>
      </div>
      <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3">
        <div className="text-[11px] text-rose-200">Broken Cover</div>
        <div className="text-lg font-extrabold font-mono text-rose-300">{summary.brokenCover}</div>
      </div>
    </div>

    {summary.flagged.length > 0 ? (
      <div className="space-y-2">
        {summary.flagged.map(({ competitor, previewOk, coverOk }) => (
          <div
            key={competitor.id}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="font-bold text-white truncate">
                {competitor.title} — <span className="text-slate-300">{competitor.artist_name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="text-slate-400">
                  {competitor.provider}:{competitor.external_id}
                </span>
                {!previewOk ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                    <span>Preview Missing</span>
                  </span>
                ) : null}
                {!coverOk ? (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <ImageOff className="w-3 h-3" aria-hidden="true" />
                    <span>Cover Broken</span>
                  </span>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              disabled={deactivatingId === competitor.id}
              onClick={() => onDeactivate(competitor.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-bold text-[11px] cursor-pointer"
            >
              <PowerOff className="w-3 h-3" aria-hidden="true" />
              <span>Deactivate</span>
            </button>
          </div>
        ))}
      </div>
    ) : (
      <div className="text-xs text-emerald-300 flex items-center gap-1.5">
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
        <span>جميع المتنافسين الذين تم فحصهم سليمون بالكامل.</span>
      </div>
    )}
  </div>
);

export const BattleHealthCheckerPanel: React.FC<BattleHealthCheckerPanelProps> = ({
  competitors,
  onRefreshLeague,
}) => {
  const [probes, setProbes] = useState<EndpointProbeResult[]>([]);
  const [probingEndpoints, setProbingEndpoints] = useState(false);
  const [auditingRoster, setAuditingRoster] = useState(false);
  const [auditSummary, setAuditSummary] = useState<HealthAuditSummary | null>(null);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);

  const handleRunDiagnostics = async (): Promise<void> => {
    setProbingEndpoints(true);
    const results = await Promise.all([
      probeEndpoint(
        'worker-catalog',
        'Worker /battle/catalog',
        `${BATTLE_WORKER_BASE}/battle/catalog?country=ALL&genre=hiphop_rap&limit=8`,
        (json) => (Array.isArray(json.items) ? json.items.length : null),
      ),
      probeEndpoint(
        'worker-artist',
        'Worker /battle/artist-profile',
        `${BATTLE_WORKER_BASE}/battle/artist-profile?artist=Kendrick+Lamar`,
      ),
      probeEndpoint(
        'itunes-fallback',
        'Browser iTunes Search API',
        'https://itunes.apple.com/search?term=hip+hop&media=music&entity=song&country=us&limit=8',
        (json) => (Array.isArray(json.results) ? json.results.length : null),
      ),
    ]);
    setProbes(results);
    setProbingEndpoints(false);
  };

  const handleAuditCompetitors = async (): Promise<void> => {
    setAuditingRoster(true);
    const activeSlice = competitors.filter((c) => c.is_active).slice(0, 25);
    const summary = await auditCompetitorSlice(activeSlice);
    setAuditSummary(summary);
    setAuditingRoster(false);
  };

  const handleDeactivateCompetitor = async (competitorId: string): Promise<void> => {
    if (!isSupabaseConfigured) return;
    setDeactivatingId(competitorId);
    const { error } = await supabase
      .from('battle_competitors')
      .update({ is_active: false })
      .eq('id', competitorId);
    setDeactivatingId(null);

    if (!error) {
      setAuditSummary((prev) =>
        prev
          ? { ...prev, flagged: prev.flagged.filter((f) => f.competitor.id !== competitorId) }
          : null,
      );
      onRefreshLeague();
    }
  };

  const activeCount = competitors.filter((c) => c.is_active).slice(0, 25).length;

  return (
    <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-emerald-300" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-extrabold text-white m-0">
              فاحص صحة الروابط الصوتية والصور (Preview & Art Health Checker)
            </h3>
            <p className="text-xs text-slate-400 m-0">
              فحص فوري لمسارات Worker وiTunes وفحص متنافسي الدوري النشطين (حتى 25 متنافساً)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRunDiagnostics()}
            disabled={probingEndpoints}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-400 text-slate-950 text-xs font-extrabold hover:bg-cyan-300 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${probingEndpoints ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Run Diagnostics</span>
          </button>

          <button
            type="button"
            onClick={() => void handleAuditCompetitors()}
            disabled={auditingRoster || competitors.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Audit League Roster ({activeCount})</span>
          </button>
        </div>
      </div>

      {probes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {probes.map((probe) => (
            <div
              key={probe.id}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-white truncate">{probe.label}</div>
                <div className="text-[11px] font-mono text-slate-400">
                  {probe.detail} · {probe.latencyMs}ms
                </div>
              </div>
              {probe.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
      ) : null}

      {auditSummary ? (
        <HealthAuditReportView
          summary={auditSummary}
          deactivatingId={deactivatingId}
          onDeactivate={(id) => void handleDeactivateCompetitor(id)}
        />
      ) : null}
    </section>
  );
};
