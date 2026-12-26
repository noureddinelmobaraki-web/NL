import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import type { CinemaHubId } from '../progress/progressStore';

export interface ServerVoteSummary {
  upvotes: number;
  downvotes: number;
  total_votes: number;
  approval_pct: number;
  my_vote: 1 | -1 | null;
}

export type ServerVotesMap = Record<string, ServerVoteSummary>;

export interface CastServerVoteInput {
  userId: string;
  hub: CinemaHubId;
  itemId: string | number;
  serverId: string;
  vote: 1 | -1 | null;
}

const TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const summaryCache = new Map<string, { data: ServerVotesMap; ts: number }>();
const inFlightSummaries = new Map<string, Promise<ServerVotesMap>>();

function makeCacheKey(hub: CinemaHubId, itemId: string | number): string {
  return `${hub}::${String(itemId)}`;
}

export function invalidateServerVotesCache(
  hub: CinemaHubId,
  itemId: string | number,
): void {
  summaryCache.delete(makeCacheKey(hub, itemId));
}

function toMyVote(raw: unknown): 1 | -1 | null {
  const n = Number(raw);
  if (n === 1) return 1;
  if (n === -1) return -1;
  return null;
}

function normalizeSummaryRow(row: Record<string, unknown>): ServerVoteSummary {
  const upvotes = Math.max(0, Number(row.upvotes ?? 0) || 0);
  const downvotes = Math.max(0, Number(row.downvotes ?? 0) || 0);
  const totalVotes = Math.max(0, Number(row.total_votes ?? upvotes + downvotes) || 0);
  const computedPct =
    totalVotes > 0 ? Math.round((upvotes / totalVotes) * 100) : 0;
  const rawPct = Number(row.approval_pct);
  const approvalPct = Number.isFinite(rawPct) ? Math.round(rawPct) : computedPct;

  return {
    upvotes,
    downvotes,
    total_votes: totalVotes,
    approval_pct: Math.min(100, Math.max(0, approvalPct)),
    my_vote: toMyVote(row.my_vote),
  };
}

function normalizeSummaryPayload(raw: unknown): ServerVotesMap {
  const map: ServerVotesMap = {};
  if (!raw) return map;

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const serverId = typeof rec.server_id === 'string' ? rec.server_id : '';
      if (!serverId) continue;
      map[serverId] = normalizeSummaryRow(rec);
    }
    return map;
  }

  if (typeof raw === 'object') {
    for (const [serverId, entry] of Object.entries(raw as Record<string, unknown>)) {
      if (!serverId || !entry || typeof entry !== 'object') continue;
      map[serverId] = normalizeSummaryRow(entry as Record<string, unknown>);
    }
  }

  return map;
}

export async function fetchServerVotesSummary(
  hub: CinemaHubId,
  itemId: string | number,
  options?: { force?: boolean },
): Promise<ServerVotesMap> {
  if (!isSupabaseConfigured || typeof supabase.rpc !== 'function') {
    return {};
  }

  const key = makeCacheKey(hub, itemId);
  const cached = summaryCache.get(key);
  if (!options?.force && cached && Date.now() - cached.ts < TTL_MS) {
    return cached.data;
  }

  const existing = inFlightSummaries.get(key);
  if (!options?.force && existing) {
    return existing;
  }

  const task = (async (): Promise<ServerVotesMap> => {
    try {
      const { data, error } = await supabase.rpc('get_server_votes_summary', {
        p_hub: hub,
        p_item_id: String(itemId),
      });

      if (error) {
        return cached?.data ?? {};
      }

      const normalized = normalizeSummaryPayload(data);
      summaryCache.set(key, { data: normalized, ts: Date.now() });
      if (summaryCache.size > MAX_CACHE_ENTRIES) {
        const oldest = summaryCache.keys().next().value;
        if (oldest !== undefined) summaryCache.delete(oldest);
      }
      return normalized;
    } catch {
      return cached?.data ?? {};
    } finally {
      inFlightSummaries.delete(key);
    }
  })();

  inFlightSummaries.set(key, task);
  return task;
}

export async function castServerVote(input: CastServerVoteInput): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Account features are currently disabled.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const verifiedUserId = session?.user?.id;
  if (!verifiedUserId) {
    throw new Error('Authentication required to vote.');
  }

  const itemKey = String(input.itemId);

  if (input.vote === null) {
    const { error } = await supabase
      .from('server_votes')
      .delete()
      .eq('user_id', verifiedUserId)
      .eq('hub', input.hub)
      .eq('item_id', itemKey)
      .eq('server_id', input.serverId);

    if (error) {
      throw new Error(error.message || 'Failed to remove server vote');
    }
  } else {
    if (input.vote !== 1 && input.vote !== -1) {
      throw new Error('Invalid vote value.');
    }
    const { error } = await supabase.from('server_votes').upsert(
      {
        user_id: verifiedUserId,
        hub: input.hub,
        item_id: itemKey,
        server_id: input.serverId,
        vote: input.vote,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,hub,item_id,server_id' },
    );

    if (error) {
      throw new Error(error.message || 'Failed to cast server vote');
    }
  }

  invalidateServerVotesCache(input.hub, input.itemId);
}
