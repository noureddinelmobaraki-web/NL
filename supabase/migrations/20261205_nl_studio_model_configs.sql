-- Global Studio Admin Model Configurations across all 5 NL Studios
-- Table: public.nl_studio_model_configs
-- SELECT open to anon & authenticated; INSERT/UPDATE/DELETE restricted strictly to admin email.

CREATE TABLE IF NOT EXISTS public.nl_studio_model_configs (
  studio_id TEXT PRIMARY KEY CHECK (
    studio_id IN ('aiImages', 'aiVideo', 'voiceCloning', 'aiMusic', 'aiStyleLab')
  ),
  primary_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  extended_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  window_orders JSONB NOT NULL DEFAULT '{}'::jsonb,
  hidden_model_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  allow_public_edit BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.nl_studio_model_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read studio model configs" ON public.nl_studio_model_configs;
CREATE POLICY "Public read studio model configs"
  ON public.nl_studio_model_configs
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin insert studio model configs" ON public.nl_studio_model_configs;
CREATE POLICY "Admin insert studio model configs"
  ON public.nl_studio_model_configs
  FOR INSERT
  TO authenticated
  WITH CHECK (lower(auth.jwt() ->> 'email') = 'noureddinelmobaraki@gmail.com');

DROP POLICY IF EXISTS "Admin update studio model configs" ON public.nl_studio_model_configs;
CREATE POLICY "Admin update studio model configs"
  ON public.nl_studio_model_configs
  FOR UPDATE
  TO authenticated
  USING (lower(auth.jwt() ->> 'email') = 'noureddinelmobaraki@gmail.com')
  WITH CHECK (lower(auth.jwt() ->> 'email') = 'noureddinelmobaraki@gmail.com');

DROP POLICY IF EXISTS "Admin delete studio model configs" ON public.nl_studio_model_configs;
CREATE POLICY "Admin delete studio model configs"
  ON public.nl_studio_model_configs
  FOR DELETE
  TO authenticated
  USING (lower(auth.jwt() ->> 'email') = 'noureddinelmobaraki@gmail.com');
