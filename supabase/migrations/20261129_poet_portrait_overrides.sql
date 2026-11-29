-- Poet Portrait Admin Overrides (stores ONLY image URL strings; 0 bytes of image blobs in Supabase)
CREATE TABLE IF NOT EXISTS public.poet_portrait_overrides (
  poet_id TEXT PRIMARY KEY,
  poet_name TEXT NOT NULL,
  portrait_url TEXT NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.poet_portrait_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read poet portrait overrides" ON public.poet_portrait_overrides;
CREATE POLICY "Public read poet portrait overrides"
  ON public.poet_portrait_overrides
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin manage poet portrait overrides" ON public.poet_portrait_overrides;
CREATE POLICY "Admin manage poet portrait overrides"
  ON public.poet_portrait_overrides
  FOR ALL
  USING (public.is_nl_admin())
  WITH CHECK (public.is_nl_admin());
