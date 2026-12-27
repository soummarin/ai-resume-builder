-- Mirrors drizzle/migrations/0000_create_analyses.sql, which was applied to the hosted
-- database outside this folder. Idempotent: a no-op where that migration already ran.
CREATE TABLE IF NOT EXISTS public.analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('ats','job_match','skills')),
  title text NOT NULL DEFAULT '',
  score integer CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.analyses TO authenticated;
GRANT ALL ON public.analyses TO service_role;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own analyses select" ON public.analyses;
DROP POLICY IF EXISTS "Own analyses insert" ON public.analyses;
DROP POLICY IF EXISTS "Own analyses delete" ON public.analyses;
CREATE POLICY "Own analyses select" ON public.analyses FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own analyses insert" ON public.analyses FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own analyses delete" ON public.analyses FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS analyses_user_created_idx ON public.analyses (user_id, created_at DESC);
