-- ============================================================================
-- NL Music Battle Arena — Realtime Leaderboard, Atlas Ratings & Admin RPCs
-- Idempotent migration supporting atlas:*, itunes:*, deezer:* competitor IDs
-- ============================================================================

-- 1. Helper functions (admin verification + rank tier progression)
CREATE OR REPLACE FUNCTION public.is_music_battle_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(coalesce(auth.jwt() ->> 'email', '')) = 'noureddinelmobaraki@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.compute_music_battle_rank_tier(p_xp integer)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN coalesce(p_xp, 0) >= 8000 THEN 'Sovereign'
    WHEN coalesce(p_xp, 0) >= 4000 THEN 'Grandmaster'
    WHEN coalesce(p_xp, 0) >= 1800 THEN 'Maestro'
    WHEN coalesce(p_xp, 0) >= 750 THEN 'Virtuoso'
    WHEN coalesce(p_xp, 0) >= 250 THEN 'Challenger'
    ELSE 'Contender'
  END;
$$;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.music_battle_player_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'Challenger',
  avatar_url text,
  battle_xp integer NOT NULL DEFAULT 0 CHECK (battle_xp >= 0),
  rank_tier text NOT NULL DEFAULT 'Contender',
  total_duels integer NOT NULL DEFAULT 0 CHECK (total_duels >= 0),
  championships_completed integer NOT NULL DEFAULT 0 CHECK (championships_completed >= 0),
  blind_duels integer NOT NULL DEFAULT 0 CHECK (blind_duels >= 0),
  upset_picks integer NOT NULL DEFAULT 0 CHECK (upset_picks >= 0),
  current_streak integer NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  best_streak integer NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  recent_runs jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.music_battle_competitor_ratings (
  competitor_id text PRIMARY KEY,
  competitor_type text NOT NULL CHECK (competitor_type IN ('track', 'artist', 'album')),
  title text NOT NULL,
  artist_name text NOT NULL,
  cover_url text,
  country_code text NOT NULL DEFAULT 'ALL',
  primary_genre text NOT NULL DEFAULT 'all',
  elo_rating numeric NOT NULL DEFAULT 1500,
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0),
  matches_played integer NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  championships_won integer NOT NULL DEFAULT 0 CHECK (championships_won >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.music_battle_match_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  winner_id text NOT NULL,
  loser_id text NOT NULL,
  competitor_type text NOT NULL CHECK (competitor_type IN ('track', 'artist', 'album')),
  country_code text NOT NULL DEFAULT 'ALL',
  genre_id text NOT NULL DEFAULT 'all',
  duration_tier_sec integer NOT NULL CHECK (duration_tier_sec IN (5, 10, 15)),
  blind_mode boolean NOT NULL DEFAULT false,
  is_upset boolean NOT NULL DEFAULT false,
  elo_delta numeric NOT NULL DEFAULT 16,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast leaderboard & standings queries
CREATE INDEX IF NOT EXISTS idx_mb_player_profiles_xp
  ON public.music_battle_player_profiles (battle_xp DESC, total_duels DESC);

CREATE INDEX IF NOT EXISTS idx_mb_competitor_ratings_elo
  ON public.music_battle_competitor_ratings (competitor_type, elo_rating DESC);

CREATE INDEX IF NOT EXISTS idx_mb_competitor_ratings_country_genre
  ON public.music_battle_competitor_ratings (country_code, primary_genre, elo_rating DESC);

CREATE INDEX IF NOT EXISTS idx_mb_match_events_user_created
  ON public.music_battle_match_events (user_id, created_at DESC);

-- 3. Strict Row Level Security (public SELECT on leaderboards; mutations ONLY via SECURITY DEFINER RPCs)
ALTER TABLE public.music_battle_player_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_battle_competitor_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_battle_match_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read music battle player profiles" ON public.music_battle_player_profiles;
CREATE POLICY "Public read music battle player profiles"
  ON public.music_battle_player_profiles
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read music battle competitor ratings" ON public.music_battle_competitor_ratings;
CREATE POLICY "Public read music battle competitor ratings"
  ON public.music_battle_competitor_ratings
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Read own or admin music battle match events" ON public.music_battle_match_events;
CREATE POLICY "Read own or admin music battle match events"
  ON public.music_battle_match_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_music_battle_admin());

-- 4. Atomic SECURITY DEFINER RPC: record_atlas_battle_vote
CREATE OR REPLACE FUNCTION public.record_atlas_battle_vote(
  p_winner_id text,
  p_winner_title text,
  p_winner_artist text,
  p_winner_cover_url text,
  p_winner_country text,
  p_winner_genre text,
  p_loser_id text,
  p_loser_title text,
  p_loser_artist text,
  p_loser_cover_url text,
  p_loser_country text,
  p_loser_genre text,
  p_competitor_type text,
  p_duration_tier_sec integer,
  p_blind_mode boolean DEFAULT false,
  p_is_upset boolean DEFAULT false,
  p_display_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_scope text := CASE WHEN p_competitor_type IN ('track', 'artist', 'album') THEN p_competitor_type ELSE 'track' END;
  v_duration integer := CASE WHEN p_duration_tier_sec IN (5, 10, 15) THEN p_duration_tier_sec ELSE 10 END;
  v_winner_id text := left(trim(coalesce(p_winner_id, '')), 180);
  v_loser_id text := left(trim(coalesce(p_loser_id, '')), 180);
  v_winner_cover text := CASE WHEN p_winner_cover_url LIKE 'https://%' THEN left(p_winner_cover_url, 600) ELSE NULL END;
  v_loser_cover text := CASE WHEN p_loser_cover_url LIKE 'https://%' THEN left(p_loser_cover_url, 600) ELSE NULL END;
  v_avatar text := CASE WHEN p_avatar_url LIKE 'https://%' THEN left(p_avatar_url, 600) ELSE NULL END;
  v_display_name text := left(coalesce(nullif(trim(p_display_name), ''), 'Challenger'), 60);
  v_winner_country text := upper(left(coalesce(nullif(trim(p_winner_country), ''), 'ALL'), 8));
  v_loser_country text := upper(left(coalesce(nullif(trim(p_loser_country), ''), 'ALL'), 8));
  v_winner_genre text := left(coalesce(nullif(trim(p_winner_genre), ''), 'all'), 48);
  v_loser_genre text := left(coalesce(nullif(trim(p_loser_genre), ''), 'all'), 48);
  v_winner_elo numeric := 1500;
  v_loser_elo numeric := 1500;
  v_expected_winner numeric;
  v_delta numeric;
  v_xp_gain integer;
  v_next_xp integer;
  v_next_tier text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_winner_id = '' OR v_loser_id = '' OR v_winner_id = v_loser_id THEN
    RAISE EXCEPTION 'Invalid winner or loser competitor identifier';
  END IF;

  INSERT INTO public.music_battle_competitor_ratings (
    competitor_id, competitor_type, title, artist_name, cover_url, country_code, primary_genre
  )
  VALUES (
    v_winner_id,
    v_scope,
    left(coalesce(nullif(trim(p_winner_title), ''), 'Unknown Title'), 180),
    left(coalesce(nullif(trim(p_winner_artist), ''), 'Unknown Artist'), 180),
    v_winner_cover,
    v_winner_country,
    v_winner_genre
  )
  ON CONFLICT (competitor_id) DO UPDATE SET
    title = EXCLUDED.title,
    artist_name = EXCLUDED.artist_name,
    cover_url = coalesce(EXCLUDED.cover_url, public.music_battle_competitor_ratings.cover_url),
    updated_at = now();

  INSERT INTO public.music_battle_competitor_ratings (
    competitor_id, competitor_type, title, artist_name, cover_url, country_code, primary_genre
  )
  VALUES (
    v_loser_id,
    v_scope,
    left(coalesce(nullif(trim(p_loser_title), ''), 'Unknown Title'), 180),
    left(coalesce(nullif(trim(p_loser_artist), ''), 'Unknown Artist'), 180),
    v_loser_cover,
    v_loser_country,
    v_loser_genre
  )
  ON CONFLICT (competitor_id) DO UPDATE SET
    title = EXCLUDED.title,
    artist_name = EXCLUDED.artist_name,
    cover_url = coalesce(EXCLUDED.cover_url, public.music_battle_competitor_ratings.cover_url),
    updated_at = now();

  SELECT elo_rating INTO v_winner_elo
    FROM public.music_battle_competitor_ratings
    WHERE competitor_id = v_winner_id
    FOR UPDATE;

  SELECT elo_rating INTO v_loser_elo
    FROM public.music_battle_competitor_ratings
    WHERE competitor_id = v_loser_id
    FOR UPDATE;

  v_expected_winner := 1.0 / (1.0 + power(10.0, (v_loser_elo - v_winner_elo) / 400.0));
  v_delta := greatest(1.0, least(48.0, round((24.0 * (1.0 - v_expected_winner))::numeric, 2)));

  UPDATE public.music_battle_competitor_ratings
  SET
    elo_rating = round((elo_rating + v_delta)::numeric, 2),
    wins = wins + 1,
    matches_played = matches_played + 1,
    updated_at = now()
  WHERE competitor_id = v_winner_id;

  UPDATE public.music_battle_competitor_ratings
  SET
    elo_rating = greatest(800, round((elo_rating - v_delta)::numeric, 2)),
    losses = losses + 1,
    matches_played = matches_played + 1,
    updated_at = now()
  WHERE competitor_id = v_loser_id;

  INSERT INTO public.music_battle_match_events (
    user_id, winner_id, loser_id, competitor_type, country_code, genre_id,
    duration_tier_sec, blind_mode, is_upset, elo_delta
  )
  VALUES (
    v_uid, v_winner_id, v_loser_id, v_scope, v_winner_country, v_winner_genre,
    v_duration, coalesce(p_blind_mode, false), coalesce(p_is_upset, false), v_delta
  );

  v_xp_gain := 25
    + CASE WHEN coalesce(p_blind_mode, false) THEN 10 ELSE 0 END
    + CASE WHEN coalesce(p_is_upset, false) THEN 10 ELSE 0 END;

  INSERT INTO public.music_battle_player_profiles (
    user_id, display_name, avatar_url, battle_xp, rank_tier,
    total_duels, blind_duels, upset_picks, current_streak, best_streak, updated_at
  )
  VALUES (
    v_uid,
    v_display_name,
    v_avatar,
    v_xp_gain,
    public.compute_music_battle_rank_tier(v_xp_gain),
    1,
    CASE WHEN coalesce(p_blind_mode, false) THEN 1 ELSE 0 END,
    CASE WHEN coalesce(p_is_upset, false) THEN 1 ELSE 0 END,
    1,
    1,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    display_name = CASE
      WHEN nullif(trim(p_display_name), '') IS NOT NULL THEN v_display_name
      ELSE public.music_battle_player_profiles.display_name
    END,
    avatar_url = coalesce(v_avatar, public.music_battle_player_profiles.avatar_url),
    battle_xp = public.music_battle_player_profiles.battle_xp + v_xp_gain,
    rank_tier = public.compute_music_battle_rank_tier(public.music_battle_player_profiles.battle_xp + v_xp_gain),
    total_duels = public.music_battle_player_profiles.total_duels + 1,
    blind_duels = public.music_battle_player_profiles.blind_duels + CASE WHEN coalesce(p_blind_mode, false) THEN 1 ELSE 0 END,
    upset_picks = public.music_battle_player_profiles.upset_picks + CASE WHEN coalesce(p_is_upset, false) THEN 1 ELSE 0 END,
    current_streak = public.music_battle_player_profiles.current_streak + 1,
    best_streak = greatest(
      public.music_battle_player_profiles.best_streak,
      public.music_battle_player_profiles.current_streak + 1
    ),
    updated_at = now()
  RETURNING battle_xp, rank_tier INTO v_next_xp, v_next_tier;

  RETURN jsonb_build_object(
    'ok', true,
    'elo_delta', v_delta,
    'xp_awarded', v_xp_gain,
    'battle_xp', v_next_xp,
    'rank_tier', v_next_tier
  );
END;
$$;

-- 5. Atomic SECURITY DEFINER RPC: complete_atlas_championship_run
CREATE OR REPLACE FUNCTION public.complete_atlas_championship_run(
  p_champion_id text,
  p_champion_title text,
  p_champion_artist text,
  p_champion_cover_url text,
  p_competitor_type text,
  p_country_code text,
  p_genre_id text,
  p_run_summary jsonb,
  p_display_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_champ_id text := left(trim(coalesce(p_champion_id, '')), 180);
  v_scope text := CASE WHEN p_competitor_type IN ('track', 'artist', 'album') THEN p_competitor_type ELSE 'track' END;
  v_cover text := CASE WHEN p_champion_cover_url LIKE 'https://%' THEN left(p_champion_cover_url, 600) ELSE NULL END;
  v_avatar text := CASE WHEN p_avatar_url LIKE 'https://%' THEN left(p_avatar_url, 600) ELSE NULL END;
  v_display_name text := left(coalesce(nullif(trim(p_display_name), ''), 'Challenger'), 60);
  v_country text := upper(left(coalesce(nullif(trim(p_country_code), ''), 'ALL'), 8));
  v_genre text := left(coalesce(nullif(trim(p_genre_id), ''), 'all'), 48);
  v_run jsonb := coalesce(p_run_summary, '{}'::jsonb);
  v_next_xp integer;
  v_next_tier text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_champ_id <> '' THEN
    INSERT INTO public.music_battle_competitor_ratings (
      competitor_id, competitor_type, title, artist_name, cover_url, country_code, primary_genre, championships_won
    )
    VALUES (
      v_champ_id,
      v_scope,
      left(coalesce(nullif(trim(p_champion_title), ''), 'Champion'), 180),
      left(coalesce(nullif(trim(p_champion_artist), ''), 'Unknown Artist'), 180),
      v_cover,
      v_country,
      v_genre,
      1
    )
    ON CONFLICT (competitor_id) DO UPDATE SET
      championships_won = public.music_battle_competitor_ratings.championships_won + 1,
      cover_url = coalesce(EXCLUDED.cover_url, public.music_battle_competitor_ratings.cover_url),
      updated_at = now();
  END IF;

  INSERT INTO public.music_battle_player_profiles (
    user_id, display_name, avatar_url, battle_xp, rank_tier,
    championships_completed, recent_runs, updated_at
  )
  VALUES (
    v_uid,
    v_display_name,
    v_avatar,
    150,
    public.compute_music_battle_rank_tier(150),
    1,
    jsonb_build_array(v_run),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    display_name = CASE
      WHEN nullif(trim(p_display_name), '') IS NOT NULL THEN v_display_name
      ELSE public.music_battle_player_profiles.display_name
    END,
    avatar_url = coalesce(v_avatar, public.music_battle_player_profiles.avatar_url),
    battle_xp = public.music_battle_player_profiles.battle_xp + 150,
    rank_tier = public.compute_music_battle_rank_tier(public.music_battle_player_profiles.battle_xp + 150),
    championships_completed = public.music_battle_player_profiles.championships_completed + 1,
    recent_runs = (
      SELECT coalesce(jsonb_agg(elem), '[]'::jsonb)
      FROM (
        SELECT elem
        FROM jsonb_array_elements(
          jsonb_build_array(v_run) || coalesce(public.music_battle_player_profiles.recent_runs, '[]'::jsonb)
        ) WITH ORDINALITY AS t(elem, ord)
        ORDER BY ord
        LIMIT 20
      ) sub
    ),
    updated_at = now()
  RETURNING battle_xp, rank_tier INTO v_next_xp, v_next_tier;

  RETURN jsonb_build_object(
    'ok', true,
    'xp_awarded', 150,
    'battle_xp', v_next_xp,
    'rank_tier', v_next_tier
  );
END;
$$;

-- 6. Admin RPC: admin_music_battle_adjust_player
CREATE OR REPLACE FUNCTION public.admin_music_battle_adjust_player(
  p_target_user_id uuid,
  p_delta_xp integer,
  p_rank_tier text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_xp integer;
  v_next_tier text;
BEGIN
  IF NOT public.is_music_battle_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin privileges required';
  END IF;

  IF p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user_id is required';
  END IF;

  IF p_delta_xp IS NULL OR abs(p_delta_xp) > 100000 THEN
    RAISE EXCEPTION 'XP adjustment out of allowed bounds';
  END IF;

  UPDATE public.music_battle_player_profiles
  SET
    battle_xp = greatest(0, battle_xp + p_delta_xp),
    rank_tier = CASE
      WHEN nullif(trim(coalesce(p_rank_tier, '')), '') IS NOT NULL
        AND trim(p_rank_tier) IN ('Contender', 'Challenger', 'Virtuoso', 'Maestro', 'Grandmaster', 'Sovereign')
        THEN trim(p_rank_tier)
      ELSE public.compute_music_battle_rank_tier(greatest(0, battle_xp + p_delta_xp))
    END,
    updated_at = now()
  WHERE user_id = p_target_user_id
  RETURNING battle_xp, rank_tier INTO v_next_xp, v_next_tier;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Player profile not found';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', p_target_user_id,
    'battle_xp', v_next_xp,
    'rank_tier', v_next_tier
  );
END;
$$;

-- 7. Admin RPC: admin_music_battle_reset_season
CREATE OR REPLACE FUNCTION public.admin_music_battle_reset_season(
  p_confirm_phrase text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_players_reset integer := 0;
  v_competitors_reset integer := 0;
BEGIN
  IF NOT public.is_music_battle_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin privileges required';
  END IF;

  IF trim(coalesce(p_confirm_phrase, '')) <> 'RESET SEASON' THEN
    RAISE EXCEPTION 'Confirmation phrase mismatch';
  END IF;

  UPDATE public.music_battle_player_profiles
  SET
    battle_xp = 0,
    rank_tier = 'Contender',
    total_duels = 0,
    championships_completed = 0,
    blind_duels = 0,
    upset_picks = 0,
    current_streak = 0,
    recent_runs = '[]'::jsonb,
    updated_at = now();
  GET DIAGNOSTICS v_players_reset = ROW_COUNT;

  UPDATE public.music_battle_competitor_ratings
  SET
    elo_rating = 1500,
    wins = 0,
    losses = 0,
    matches_played = 0,
    championships_won = 0,
    updated_at = now();
  GET DIAGNOSTICS v_competitors_reset = ROW_COUNT;

  DELETE FROM public.music_battle_match_events;

  RETURN jsonb_build_object(
    'ok', true,
    'players_reset', v_players_reset,
    'competitors_reset', v_competitors_reset
  );
END;
$$;

-- 8. Explicit RPC execution grants
REVOKE ALL ON FUNCTION public.is_music_battle_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_atlas_battle_vote(
  text, text, text, text, text, text,
  text, text, text, text, text, text,
  text, integer, boolean, boolean, text, text
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_atlas_championship_run(
  text, text, text, text, text, text, text, jsonb, text, text
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_music_battle_adjust_player(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_music_battle_reset_season(text) TO authenticated;

-- 9. Enable Supabase Realtime publications idempotently
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'music_battle_player_profiles'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.music_battle_player_profiles;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'music_battle_competitor_ratings'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.music_battle_competitor_ratings;
    END IF;
  END IF;
END $$;
