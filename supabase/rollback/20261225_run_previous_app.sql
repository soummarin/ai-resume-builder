-- Lets the app version from before 2026-12-25 run again on the migrated database.
-- Use it only after redeploying that version. It deletes nothing and keeps the email privacy
-- fix. Not a migration: run it by hand, and remove it from effect by re-running the
-- statements it reverses (20261225100000 and 20261225104000).
BEGIN;
-- The previous version published portfolios as soon as they were generated.
ALTER TABLE public.portfolios ALTER COLUMN is_published SET DEFAULT true;
-- The previous version wrote its usage events directly.
GRANT INSERT ON public.analytics_events TO authenticated;
DROP POLICY IF EXISTS analytics_insert_any ON public.analytics_events;
CREATE POLICY analytics_insert_any ON public.analytics_events
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
COMMIT;
