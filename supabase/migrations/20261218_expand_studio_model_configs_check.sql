-- Expand public.nl_studio_model_configs studio_id CHECK constraint to all 7 NL Studios
-- Adds 'photoLab' and 'vocalRemover' alongside the original 5 studios.

DO $$
DECLARE
  constraint_rec RECORD;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.nl_studio_model_configs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%studio_id%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.nl_studio_model_configs DROP CONSTRAINT IF EXISTS %I',
      constraint_rec.conname
    );
  END LOOP;
END $$;

ALTER TABLE public.nl_studio_model_configs
  ADD CONSTRAINT nl_studio_model_configs_studio_id_check
  CHECK (
    studio_id IN (
      'aiImages',
      'photoLab',
      'aiVideo',
      'voiceCloning',
      'vocalRemover',
      'aiMusic',
      'aiStyleLab'
    )
  );
