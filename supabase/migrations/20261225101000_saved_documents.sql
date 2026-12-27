-- Saved resumes and cover letters: the user's own input plus the validated, editable content.
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('resume','cover_letter')),
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 200),
  input jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (octet_length(input::text) <= 200000),
  content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (octet_length(content::text) <= 200000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX documents_user_kind_idx ON public.documents (user_id, kind, updated_at DESC);
REVOKE ALL ON public.documents FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "documents_all_own" ON public.documents FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_documents_updated BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Remember what an interview practised so it can be listed and reopened.
ALTER TABLE public.interview_sessions ADD COLUMN IF NOT EXISTS focus text;
CREATE INDEX IF NOT EXISTS interview_user_created_idx ON public.interview_sessions (user_id, created_at DESC);
