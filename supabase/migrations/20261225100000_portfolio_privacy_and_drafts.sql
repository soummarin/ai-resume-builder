-- PRIVACY FIX. "portfolios_public_read" also applied to every signed-in user, and that role
-- holds a table-wide SELECT grant, so any account could read the email (and owner id) of every
-- published portfolio. Public pages are always read with the anonymous role, so the public
-- policy is limited to anon and anon gets only the columns a public page shows.
DROP POLICY IF EXISTS "portfolios_public_read" ON public.portfolios;
CREATE POLICY "portfolios_public_read" ON public.portfolios
  FOR SELECT TO anon USING (is_published = true);

REVOKE ALL ON public.portfolios FROM anon;
-- Table-level REVOKE does not remove column-level grants.
REVOKE SELECT (id, user_id, slug, full_name, headline, about, links, skills, projects, experience, theme, is_published, created_at, updated_at)
  ON public.portfolios FROM anon;
GRANT SELECT (slug, full_name, headline, about, links, skills, projects, experience, theme, is_published)
  ON public.portfolios TO anon;

-- New portfolios start as private drafts. Existing rows keep their current state.
ALTER TABLE public.portfolios ALTER COLUMN is_published SET DEFAULT false;
