import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import type {
  BattleDurationTierSec,
  BattleLeagueStatus,
} from '../types/battleTypes';
import {
  COUNTRY_ISO_REGEX,
  INITIAL_CREATE_LEAGUE_FORM,
  SLUG_REGEX,
  UUID_REGEX,
  type AdminBattleCompetitorRow,
  type AdminBattleLeagueRow,
  type CreateLeagueFormState,
} from './adminBattleTypes';

function validateCreateLeagueForm(form: CreateLeagueFormState): string | null {
  if (!SLUG_REGEX.test(form.slug)) {
    return 'صيغة المعرف (Slug) غير صالحة: أحرف إنجليزية صغيرة وأرقام وشرطة فقط (2-64).';
  }
  if (!form.title_ar.trim() || !form.title_en.trim()) {
    return 'يرجى إدخال العنوان بالعربية والإنجليزية.';
  }
  if (!COUNTRY_ISO_REGEX.test(form.country_code)) {
    return 'رمز الدولة يجب أن يكون ALL أو رمز ISO من حرفين (مثل MA أو US).';
  }
  return null;
}

async function insertBattleLeagueRow(
  form: CreateLeagueFormState,
  leagues: readonly AdminBattleLeagueRow[],
): Promise<string | null> {
  const nextOrder = leagues.reduce((max, row) => Math.max(max, row.sort_order ?? 0), 0) + 1;
  const { error } = await supabase.from('battle_leagues').insert({
    slug: form.slug,
    title_ar: form.title_ar.trim(),
    title_en: form.title_en.trim(),
    country_code: form.country_code,
    region: form.region,
    super_genre: form.super_genre.trim() || 'all',
    sub_genre: 'all',
    line_code: form.country_code,
    accent_hex: '#f59e0b',
    secondary_hex: '#06b6d4',
    competitor_scope: 'track',
    default_format: form.default_format,
    default_duration_sec: form.default_duration_sec,
    allowed_durations_json: [5, 10, 15],
    season_number: 1,
    status: 'live',
    is_default: false,
    sort_order: nextOrder,
    rules_json: {},
  });
  return error ? error.message : null;
}

function useXpAdjustmentState() {
  const [xpUserId, setXpUserId] = useState('');
  const [xpDelta, setXpDelta] = useState('100');
  const [xpReason, setXpReason] = useState('');
  const [xpSubmitting, setXpSubmitting] = useState(false);
  const [xpFeedback, setXpFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  const adjustXp = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const target = xpUserId.trim();
    const parsedDelta = Number.parseInt(xpDelta, 10);
    if (!UUID_REGEX.test(target)) {
      setXpFeedback({ type: 'err', message: 'يرجى إدخال معرّف مستخدم UUID صالح.' });
      return;
    }
    if (!Number.isInteger(parsedDelta) || parsedDelta === 0) {
      setXpFeedback({ type: 'err', message: 'أدخل قيمة عددية صحيحة غير صفرية للنقاط.' });
      return;
    }

    setXpSubmitting(true);
    setXpFeedback(null);
    const { error } = await supabase.rpc('admin_adjust_user_battle_xp', {
      p_target_user_id: target,
      p_delta_xp: parsedDelta,
      p_reason: xpReason.trim() || 'Admin manual adjustment',
    });

    if (error) setXpFeedback({ type: 'err', message: error.message });
    else setXpFeedback({ type: 'ok', message: `تم تحديث نقاط اللاعب (${parsedDelta > 0 ? '+' : ''}${parsedDelta} XP).` });
    setXpSubmitting(false);
  };

  return {
    xpUserId,
    setXpUserId,
    xpDelta,
    setXpDelta,
    xpReason,
    setXpReason,
    xpSubmitting,
    xpFeedback,
    adjustXp,
  };
}

export function useAdminMusicBattleController() {
  const [leagues, setLeagues] = useState<AdminBattleLeagueRow[]>([]);
  const [leaguesLoading, setLeaguesLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [busyLeagueId, setBusyLeagueId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateLeagueFormState>(INITIAL_CREATE_LEAGUE_FORM);
  const [creatingLeague, setCreatingLeague] = useState(false);
  const [selectedLeagueId, setSelectedLeagueId] = useState('');
  const [competitors, setCompetitors] = useState<AdminBattleCompetitorRow[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [busyCompetitorId, setBusyCompetitorId] = useState<string | null>(null);
  const xpState = useXpAdjustmentState();

  const fetchLeagues = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLeaguesLoading(true);
    setErrorBanner(null);
    const { data, error } = await supabase
      .from('battle_leagues')
      .select(
        'id, slug, title_ar, title_en, country_code, region, super_genre, sub_genre, line_code, competitor_scope, default_format, default_duration_sec, status, is_default, sort_order',
      )
      .order('sort_order', { ascending: true })
      .limit(100);

    if (error) {
      setErrorBanner(error.message);
      setLeaguesLoading(false);
      return;
    }

    const rows = (data ?? []) as AdminBattleLeagueRow[];
    setLeagues(rows);
    setSelectedLeagueId((prev) => (prev && rows.some((r) => r.id === prev) ? prev : rows[0]?.id ?? ''));
    setLeaguesLoading(false);
  }, []);

  const fetchRoster = useCallback(async (leagueId: string) => {
    if (!isSupabaseConfigured || !leagueId) {
      setCompetitors([]);
      return;
    }
    setRosterLoading(true);
    const { data, error } = await supabase
      .from('battle_competitors')
      .select(
        'id, league_id, provider, external_id, title, artist_name, country_code, cover_url, preview_url, elo_rating, wins, losses, is_active, is_pinned',
      )
      .eq('league_id', leagueId)
      .order('elo_rating', { ascending: false })
      .limit(25);

    if (error) setErrorBanner(error.message);
    else setCompetitors((data ?? []) as AdminBattleCompetitorRow[]);
    setRosterLoading(false);
  }, []);

  useEffect(() => {
    void fetchLeagues();
  }, [fetchLeagues]);

  useEffect(() => {
    if (selectedLeagueId) void fetchRoster(selectedLeagueId);
  }, [selectedLeagueId, fetchRoster]);

  const updateLeague = async (
    leagueId: string,
    patch: Partial<{ status: BattleLeagueStatus; default_duration_sec: BattleDurationTierSec }>,
  ): Promise<void> => {
    setBusyLeagueId(leagueId);
    setErrorBanner(null);
    const { error } = await supabase.from('battle_leagues').update(patch).eq('id', leagueId);
    if (error) setErrorBanner(error.message);
    else setLeagues((prev) => prev.map((lg) => (lg.id === leagueId ? { ...lg, ...patch } : lg)));
    setBusyLeagueId(null);
  };

  const promoteDefault = async (leagueId: string): Promise<void> => {
    setBusyLeagueId(leagueId);
    setErrorBanner(null);
    const clearRes = await supabase.from('battle_leagues').update({ is_default: false }).neq('id', leagueId);
    if (clearRes.error) {
      setErrorBanner(clearRes.error.message);
      setBusyLeagueId(null);
      return;
    }
    const setRes = await supabase.from('battle_leagues').update({ is_default: true }).eq('id', leagueId);
    if (setRes.error) setErrorBanner(setRes.error.message);
    else setLeagues((prev) => prev.map((lg) => ({ ...lg, is_default: lg.id === leagueId })));
    setBusyLeagueId(null);
  };

  const createLeague = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const validationError = validateCreateLeagueForm(createForm);
    if (validationError) {
      setErrorBanner(validationError);
      return;
    }
    setCreatingLeague(true);
    setErrorBanner(null);
    const insertError = await insertBattleLeagueRow(createForm, leagues);
    if (insertError) setErrorBanner(insertError);
    else {
      setCreateForm(INITIAL_CREATE_LEAGUE_FORM);
      setCreateOpen(false);
      await fetchLeagues();
    }
    setCreatingLeague(false);
  };

  const toggleCompetitor = async (
    competitor: AdminBattleCompetitorRow,
    field: 'is_active' | 'is_pinned',
  ): Promise<void> => {
    const nextVal = !competitor[field];
    setBusyCompetitorId(competitor.id);
    const { error } = await supabase
      .from('battle_competitors')
      .update({ [field]: nextVal })
      .eq('id', competitor.id);

    if (error) setErrorBanner(error.message);
    else {
      setCompetitors((prev) =>
        prev.map((row) => (row.id === competitor.id ? { ...row, [field]: nextVal } : row)),
      );
    }
    setBusyCompetitorId(null);
  };

  return {
    leagues,
    leaguesLoading,
    errorBanner,
    busyLeagueId,
    createOpen,
    setCreateOpen,
    createForm,
    setCreateForm,
    creatingLeague,
    selectedLeagueId,
    setSelectedLeagueId,
    competitors,
    rosterLoading,
    busyCompetitorId,
    ...xpState,
    fetchLeagues,
    fetchRoster,
    updateLeague,
    promoteDefault,
    createLeague,
    toggleCompetitor,
  };
}
