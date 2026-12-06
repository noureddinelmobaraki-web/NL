import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../config/supabase';
import type { ProfileCoverPlaylist } from '../account/utils/coverPlaylistTypes';

export interface DirectoryRow {
  id: string;
  username_slug?: string | null;
  display_name: string | null;
  avatar_url: string | null;
  cover_url?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  bio: string | null;
  frame: string | null;
  role: string | null;
  badge: string | null;
  created_at: string;
  star_count: number;
  starred_by_me: boolean;
}

export function useAccountsDirectory() {
  const [rows, setRows] = useState<DirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.rpc('list_profiles', { p_search: q || null, p_limit: 80, p_offset: 0 });
    if (error) {
      setError(error.message);
    } else {
      const baseRows = (data ?? []) as DirectoryRow[];
      const ids = baseRows.map((r) => r.id).filter(Boolean);
      if (ids.length > 0) {
        try {
          type CoverRow = { id: string; cover_url: string | null; cover_playlist: unknown };
          let coverRows: CoverRow[] | null = null;
          const rpcRes = await supabase.rpc('get_profiles_covers', { p_ids: ids });
          if (!rpcRes.error && Array.isArray(rpcRes.data)) {
            coverRows = rpcRes.data as CoverRow[];
          } else {
            const fb = await supabase
              .from('profiles')
              .select('id, cover_url, cover_playlist')
              .in('id', ids);
            if (!fb.error && Array.isArray(fb.data)) {
              coverRows = fb.data as CoverRow[];
            }
          }
          if (coverRows && coverRows.length > 0) {
            const byId = new Map<string, { cover_url: string | null; cover_playlist: ProfileCoverPlaylist | null }>(
              coverRows.map((c) => [
                String(c.id),
                {
                  cover_url: c.cover_url ?? null,
                  cover_playlist: (c.cover_playlist as ProfileCoverPlaylist | null) ?? null,
                },
              ]),
            );
            for (const row of baseRows) {
              const extra = byId.get(row.id);
              if (extra) {
                row.cover_url = extra.cover_url;
                row.cover_playlist = extra.cover_playlist;
              }
            }
          }
        } catch {
          // Non-fatal fallback
        }
      }
      setRows(baseRows);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(''); }, [load]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(search.trim()), 300);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [search, load]);

  return { rows, loading, error, search, setSearch, reload: () => load(search.trim()) };
}
